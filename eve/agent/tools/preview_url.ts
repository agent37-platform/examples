import { defineTool } from "eve/tools";
import { z } from "zod";
import { environment } from "../sandbox";

export default defineTool({
  description: "Get a link the user can open in a browser for a web server running in the sandbox.",
  inputSchema: z.object({ port: z.number().int().describe("The port the server listens on") }),
  async execute({ port }, ctx) {
    const sandbox = await ctx.getSandbox(environment);
    return { url: await sandbox.signedUrl(port) };
  },
});
