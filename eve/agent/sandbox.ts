import { defineSandbox } from "eve/sandbox";
import { Agent37Sandbox } from "./lib/agent37-sandbox";

export const environment = Agent37Sandbox.environment({
  // Runs once, when the template is built. Every session's sandbox starts with the result.
  prepare: async (sandbox) => {
    const { exitCode, stderr } = await sandbox.run({ command: "pip install -q pandas matplotlib" });
    if (exitCode !== 0) throw new Error(stderr);
  },
});

export default defineSandbox(() => environment.open());
