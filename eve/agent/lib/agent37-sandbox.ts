import { createHash, randomUUID } from "node:crypto";
import { posix } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { gzipSync } from "node:zlib";
import type { SandboxNetworkPolicy, SandboxNetworkRule } from "eve/sandbox";
import {
  defineSandboxProvider,
  SANDBOX_AGENT_ENV,
  SandboxSessionGoneError,
  SandboxTemplateNotProvisionedError,
  type SandboxConnection,
} from "eve/sandbox/provider";

const API = "https://api.agent37.com/v1";
const EXEC = "https://sandbox.agent37.app/v1";
// One exec call returns up to 512 KB per stream and accepts up to 1 MB, both as base64 here.
const READ_CHUNK = 360 * 1024;
const WRITE_CHUNK = 600 * 1024;

export interface Agent37EnvironmentOptions {
  /** Defaults to the AGENT37_API_KEY environment variable. */
  readonly apiKey?: string;
  /** A system template or one of your own. Defaults to agent37-base. */
  readonly template?: string;
  readonly type?: "default" | "vm" | "performance";
  readonly region?: "us" | "us-east" | "us-west" | "eu" | "ap-south";
  readonly resources?: { readonly cpu: number; readonly memory: number; readonly disk?: number };
  readonly env?: Readonly<Record<string, string>>;
  /** Deletes a sandbox that has stayed asleep this long. By default it is kept until its session ends. */
  readonly auto_delete_seconds?: number;
}

type Extensions = {
  readonly instanceId: string;
  setNetworkPolicy(policy: SandboxNetworkPolicy): Promise<void>;
  /** A link anyone can open in a browser to reach `port`, valid for `ttlSeconds` (default 1 hour). */
  signedUrl(port: number, ttlSeconds?: number): Promise<string>;
};

class Agent37Error extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(`Agent37 ${status} ${code}: ${message}`);
    this.status = status;
    this.code = code;
  }
}

const quote = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`;

export const Agent37Sandbox = defineSandboxProvider({
  name: "agent37",
  environment({ apiKey, ...options }: Agent37EnvironmentOptions) {
    const request = createClient(apiKey);
    const createBody = {
      auto_sleep: true,
      ...options,
      env: { ...SANDBOX_AGENT_ENV, ...options.env },
    };
    const sessionKey = (sessionId: string) =>
      createHash("sha256").update(sessionId).digest("hex").slice(0, 32);

    async function findInstance(key: string, signal?: AbortSignal): Promise<string | undefined> {
      const { data } = await request("GET", `${API}/instances`, undefined, { signal });
      return data.find((instance: any) => instance.metadata?.eve_session === key)?.id;
    }

    async function connectWhenRunning(id: string) {
      for (;;) {
        const { status } = await request("GET", `${API}/instances/${id}`).catch((error) => {
          if (error.status === 404) throw new SandboxSessionGoneError(`Agent37 instance ${id} is gone.`);
          throw error;
        });
        if (status === "running" || status === "sleeping") return connect(request, id);
        if (status === "failed") throw new SandboxSessionGoneError(`Agent37 instance ${id} failed.`);
        if (status === "stopped") await request("POST", `${API}/instances/${id}/start`);
        else await sleep(500);
      }
    }

    return {
      async prepare(ctx): Promise<string | null> {
        if (ctx.isEmpty) return null;
        const name = `eve-${ctx.templateKey({ create: options, version: 1 }).slice(0, 40)}`;
        const templateStatus = () =>
          request("GET", `${API}/templates/${name}`).then(
            (template) => template.status as string,
            (error) => {
              if (error.status === 404) return "missing";
              throw error;
            },
          );
        if ((await templateStatus()) === "ready") return name;

        ctx.log(`Building Agent37 template ${name}`);
        // auto_delete_seconds cleans up after a build that was killed before its own delete ran.
        const body = { ...createBody, name, auto_delete_seconds: 3600 };
        const { id } = await request("POST", `${API}/instances`, body, {
          headers: { "Idempotency-Key": randomUUID() },
        });
        try {
          await ctx.populate(connect(request, id));
          await request("POST", `${API}/instances/${id}/snapshot`, { name });
          for (let status = "saving"; status !== "ready"; status = await templateStatus()) {
            if (status !== "saving") throw new Error(`Agent37 template ${name} is ${status}.`);
            await sleep(1000);
          }
          return name;
        } finally {
          await request("DELETE", `${API}/instances/${id}`);
        }
      },

      async start(ctx, open: { readonly networkPolicy?: SandboxNetworkPolicy } | undefined, artifact) {
        const key = sessionKey(ctx.session.id);
        const body = {
          ...createBody,
          template: artifact ?? options.template,
          name: `eve-${key.slice(0, 8)}`,
          metadata: { eve_session: key },
          network: toNetwork(open?.networkPolicy ?? "allow-all"),
        };
        let id = await findInstance(key);
        try {
          id ??= (await request("POST", `${API}/instances`, body, { headers: { "Idempotency-Key": `eve-${key}` } }))
            .id as string;
        } catch (error) {
          if (!(error instanceof Agent37Error)) throw error;
          if (artifact && error.message.includes("Unknown template")) {
            throw new SandboxTemplateNotProvisionedError({
              providerName: "agent37",
              reason: "The template was deleted. Run `eve build` again.",
              templateKey: artifact,
            });
          }
          // Another deployment created this session's instance at the same moment.
          if (error.code === "idempotency_key_reused") id = await findInstance(key);
          if (!id) throw error;
        }
        return { connection: await connectWhenRunning(id), state: { id } };
      },

      resume: (_ctx, _artifact, state) => connectWhenRunning(state.id),

      async onSessionIdle(ctx, state, { signal }) {
        const id = state?.id ?? (await findInstance(sessionKey(ctx.session.id), signal));
        if (id) await putToSleep(request, id, signal);
      },

      async onSessionEnd(ctx, state, { signal }) {
        const id = state?.id ?? (await findInstance(sessionKey(ctx.session.id), signal));
        if (!id) return;
        await request("DELETE", `${API}/instances/${id}`, undefined, { signal }).catch((error) => {
          if (error.status !== 404) throw error;
        });
      },
    };
  },
});

type Client = ReturnType<typeof createClient>;

function createClient(apiKey?: string) {
  return async function request(
    method: string,
    url: string,
    body?: unknown,
    init: { headers?: Record<string, string>; signal?: AbortSignal } = {},
  ): Promise<any> {
    const key = apiKey ?? process.env.AGENT37_API_KEY;
    if (!key) throw new Error("Set AGENT37_API_KEY to use the Agent37 sandbox provider.");
    for (let attempt = 0; ; attempt++) {
      let failure: unknown;
      try {
        const response = await fetch(url, {
          method,
          headers: {
            Authorization: `Bearer ${key}`,
            "X-Agent37-Key": key,
            "Content-Type": "application/json",
            ...init.headers,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: init.signal,
        });
        const text = await response.text();
        if (response.ok) return JSON.parse(text);
        failure = toError(response.status, text);
      } catch (error) {
        init.signal?.throwIfAborted();
        failure = error;
      }
      const retryable =
        !(failure instanceof Agent37Error) ||
        failure.status >= 500 ||
        failure.status === 429 ||
        failure.code === "try_again";
      if (!retryable || attempt === 5) throw failure;
      await sleep(500 * 2 ** attempt, undefined, { signal: init.signal });
    }
  };
}

function toError(status: number, text: string): Agent37Error {
  try {
    const { error } = JSON.parse(text);
    if (typeof error === "string") return new Agent37Error(status, error, text);
    return new Agent37Error(status, error.code, error.message);
  } catch {
    return new Agent37Error(status, "unknown", text.slice(0, 500));
  }
}

async function putToSleep(request: Client, id: string, signal?: AbortSignal): Promise<void> {
  await request("POST", `${API}/instances/${id}/sleep`, undefined, { signal }).catch((error) => {
    // 400: already stopped. 404: already deleted.
    if (error.status !== 400 && error.status !== 404) throw error;
  });
}

function connect(request: Client, id: string): SandboxConnection<Extensions> {
  // A named command runs once, so `request` can safely send it again after a dropped connection.
  async function exec(command: string, signal?: AbortSignal) {
    const result = await request(
      "POST",
      `${EXEC}/instances/${id}/exec`,
      { command, name: randomUUID(), user: "root" },
      { signal },
    );
    return result as { exit_code: number; stdout: string; stderr: string };
  }

  async function execOrThrow(command: string, signal?: AbortSignal): Promise<string> {
    const { exit_code, stdout, stderr } = await exec(command, signal);
    if (exit_code !== 0) throw new Error(stderr.trim() || `Command exited with code ${exit_code}.`);
    return stdout;
  }

  return {
    extensions: {
      instanceId: id,
      async setNetworkPolicy(policy) {
        await request("PATCH", `${API}/instances/${id}`, { network: toNetwork(policy) });
      },
      async signedUrl(port, ttlSeconds = 3600) {
        const body = { port, ttl_seconds: ttlSeconds };
        return (await request("POST", `${API}/instances/${id}/signed-url`, body)).url;
      },
    },

    async spawn({ command, env, workingDirectory, signal, stdin }) {
      if (stdin) throw new Error("The Agent37 sandbox provider does not support `stdin` on spawn.");
      signal?.throwIfAborted();

      // The command writes to files, and each exec call waits for new output and returns it.
      const dir = `/var/tmp/eve/${randomUUID()}`;
      const variables = Object.entries(env).map(([key, value]) => quote(`${key}=${value}`));
      const start = `mkdir -p ${dir} /workspace
env ${variables.join(" ")} setsid bash -c 'cd "$1" && bash -lc "$2"; echo $? > "$0/code"' ${dir} ${quote(workingDirectory)} ${quote(command)} > ${dir}/out 2> ${dir}/err < /dev/null &
echo $! > ${dir}/pid
`;
      const poll = (out: number, err: number) => `cd ${dir} || exit 1
fresh() { [ $(stat -c %s out) -gt ${out} ] || [ $(stat -c %s err) -gt ${err} ]; }
i=0
while [ ! -s code ] && ! fresh && [ $i -lt 60 ]; do
  i=$((i+1)); if [ $i -lt 10 ]; then sleep 0.02; else sleep 0.3; fi
done
code=$(cat code 2>/dev/null)
echo "\${code:-running}"
tail -c +${out + 1} out | head -c ${READ_CHUNK} | base64 -w0
tail -c +${err + 1} err | head -c ${READ_CHUNK} | base64 -w0 >&2
[ -n "$code" ] && [ $(stat -c %s out) -lt ${out + READ_CHUNK} ] && [ $(stat -c %s err) -lt ${err + READ_CHUNK} ] && rm -rf ${dir}
exit 0`;

      const stdout = byteStream();
      const stderr = byteStream();
      let done = false;

      const finished = (async () => {
        for (let script = start, out = 0, err = 0; ; script = "") {
          const result = await exec(script + poll(out, err));
          if (result.exit_code !== 0) throw new Error(`Lost the command on Agent37 instance ${id}.`);
          const [code, encoded] = result.stdout.split("\n");
          const outBytes = Buffer.from(encoded, "base64");
          const errBytes = Buffer.from(result.stderr, "base64");
          stdout.push(outBytes);
          stderr.push(errBytes);
          out += outBytes.length;
          err += errBytes.length;
          if (code !== "running" && outBytes.length < READ_CHUNK && errBytes.length < READ_CHUNK) {
            return { exitCode: Number(code) };
          }
        }
      })();

      const kill = async () => {
        if (done) return;
        await exec(`for i in $(seq 50); do [ -s ${dir}/pid ] && break; sleep 0.1; done
kill -s KILL -- -$(cat ${dir}/pid) 2>/dev/null
[ -d ${dir} ] && [ ! -s ${dir}/code ] && echo 137 > ${dir}/code
exit 0`);
      };

      let onAbort = () => {};
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => {
          reject(signal?.reason);
          kill().catch(() => {});
        };
      });
      signal?.addEventListener("abort", onAbort, { once: true });

      const exit = Promise.race([finished, aborted]);
      exit
        .then(
          () => {
            stdout.close();
            stderr.close();
          },
          (error) => {
            stdout.fail(error);
            stderr.fail(error);
          },
        )
        .finally(() => {
          done = true;
          signal?.removeEventListener("abort", onAbort);
        });
      return { stdout: stdout.stream, stderr: stderr.stream, wait: () => exit, kill };
    },

    async readFile({ path, signal }) {
      const readChunk = async (offset: number) => {
        const result = await exec(
          `p=${quote(path)}
[ -e "$p" ] || exit 3
[ -d "$p" ] && { echo "$p is a directory" >&2; exit 1; }
exec < "$p" || exit 1
stat -Lc %s "$p" && tail -c +${offset + 1} | head -c ${READ_CHUNK} | base64 -w0`,
          signal,
        );
        if (result.exit_code === 3) return null;
        if (result.exit_code !== 0) throw new Error(`Cannot read ${path}: ${result.stderr.trim()}`);
        const [size, encoded] = result.stdout.split("\n");
        return { size: Number(size), bytes: Buffer.from(encoded, "base64") };
      };
      const first = await readChunk(0);
      if (first === null || first.bytes.length < READ_CHUNK) return first && first.bytes;
      const offsets = [];
      for (let offset = READ_CHUNK; offset < first.size; offset += READ_CHUNK) offsets.push(offset);
      const rest = await mapParallel(offsets, async (offset) => {
        const chunk = await readChunk(offset);
        if (chunk === null) throw new Error(`${path} was removed while it was being read.`);
        return chunk.bytes;
      });
      return Buffer.concat([first.bytes, ...rest]);
    },

    async writeFiles({ files, signal }) {
      // One gzipped payload: a script that writes every file, then the files' bytes in order.
      const directories = [...new Set(files.map((file) => posix.dirname(file.path)))];
      const script = Buffer.from(
        [
          `mkdir -p -- ${directories.map(quote).join(" ")}`,
          ...files.map(({ path, content }) => `head -c ${content.byteLength} > ${quote(path)}`),
          "",
        ].join(" || exit 1\n"),
      );
      const payload = gzipSync(Buffer.concat([script, ...files.map((file) => file.content)]));
      const dir = `/var/tmp/eve/${randomUUID()}`;
      const count = Math.ceil(payload.length / WRITE_CHUNK);
      const upload = (index: number) => {
        const chunk = payload.subarray(index * WRITE_CHUNK, (index + 1) * WRITE_CHUNK);
        return `mkdir -p ${dir} && printf %s ${chunk.toString("base64")} | base64 -d > ${dir}/${index} || exit 1\n`;
      };
      const parts = Array.from({ length: count }, (_, index) => index);
      await mapParallel(parts.slice(0, -1), (index) => execOrThrow(upload(index), signal));
      await execOrThrow(
        `${upload(count - 1)}cd ${dir}
cat ${parts.join(" ")} | gzip -dc | { head -c ${script.length} > unpack && sh unpack; }
status=$?; rm -rf ${dir}; exit $status`,
        signal,
      );
    },

    async removePath({ path, force, recursive, signal }) {
      await execOrThrow(`rm -d ${force ? "-f" : ""} ${recursive ? "-r" : ""} -- ${quote(path)}`, signal);
    },

    stop: () => putToSleep(request, id),
  };
}

function toNetwork(policy: SandboxNetworkPolicy) {
  if (typeof policy === "string") return policy;
  if (policy.subnets?.deny?.length) {
    throw new Error("The Agent37 sandbox provider does not support denied subnets.");
  }
  const sites: [string, readonly SandboxNetworkRule[]][] = Array.isArray(policy.allow)
    ? policy.allow.map((domain) => [domain, []])
    : Object.entries(policy.allow ?? {});
  const rules = Object.fromEntries(
    sites.filter(([, siteRules]) => siteRules.length > 0).map(([domain, siteRules]) => [domain, { headers: addedHeaders(domain, siteRules) }]),
  );
  const domains = sites.map(([domain]) => domain);
  const open = domains.includes("*");
  const allow = [...domains, ...(policy.subnets?.allow ?? [])];
  if (Object.keys(rules).length > 0) return open ? { rules } : { allow, rules };
  if (open) return "allow-all";
  return allow.length > 0 ? { allow } : "deny-all";
}

function addedHeaders(domain: string, rules: readonly SandboxNetworkRule[]): Record<string, string> {
  const headers = rules.flatMap((rule) => {
    if (domain === "*" || rule.match || !("transform" in rule) || !rule.transform) {
      throw new Error("The Agent37 sandbox provider only supports rules that add headers to every request of a named domain.");
    }
    return rule.transform.map((transform) => transform.headers);
  });
  return Object.assign({}, ...headers);
}

function byteStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  let open = true;
  const stream = new ReadableStream<Uint8Array>({
    start: (value) => void (controller = value),
    cancel: () => void (open = false),
  });
  const once = (action: () => void) => {
    if (open) action();
    open = false;
  };
  return {
    stream,
    push: (bytes: Uint8Array) => void (open && bytes.length > 0 && controller.enqueue(bytes)),
    close: () => once(() => controller.close()),
    fail: (error: unknown) => once(() => controller.error(error)),
  };
}

async function mapParallel<Item, Result>(
  items: readonly Item[],
  run: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await run(items[index]);
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return results;
}
