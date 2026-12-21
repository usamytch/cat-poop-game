import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { buildFileBootstrap } from "../build-file-bootstrap.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("Finder/file:// launch", () => {
  it("keeps the generated classic bootstrap in sync with the ESM runtime", () => {
    const generated = readFileSync(join(ROOT, "js/game-bootstrap-file.js"), "utf8");
    expect(generated).toBe(buildFileBootstrap(ROOT));
  });

  it("installs runtime boundaries and loads classic game scripts in order", async () => {
    const appendedScripts = [];
    const document = {
      createElement: () => ({}),
      body: {
        appendChild(script) {
          appendedScripts.push(script.src);
          queueMicrotask(() => script.onload());
        },
      },
    };
    const context = vm.createContext({ console, document });
    const generated = readFileSync(join(ROOT, "js/game-bootstrap-file.js"), "utf8");

    vm.runInContext(generated, context);
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(context.GameClock).toBeTypeOf("function");
    expect(context.GameState.START).toBe("start");
    expect(context.gameState).toBe("start");
    expect(context.gameEvents).toBeTruthy();
    expect(context.sessionTelemetry).toBeTruthy();
    expect(appendedScripts).toEqual([
      "js/game-event-handlers.js?v=1",
      "js/game.js?v=28",
    ]);
  });

  it("selects the classic bootstrap only for file URLs", () => {
    const index = readFileSync(join(ROOT, "index.html"), "utf8");
    expect(index).toContain('location.protocol === "file:"');
    expect(index).toContain('bootstrap.type = "module"');
    expect(index).toContain('bootstrap.src = "js/game-bootstrap-file.js?v=7"');
    expect(index).toContain('bootstrap.src = "js/game-bootstrap.js?v=11"');
  });
});
