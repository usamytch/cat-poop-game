import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function source(path) {
  return readFileSync(join(ROOT, path), "utf8");
}

describe("architecture boundaries", () => {
  it("keeps GameState writes and comparisons behind the typed contract", () => {
    const offenders = readdirSync(join(ROOT, "js"))
      .filter(file => file.endsWith(".js"))
      .filter(file => {
        const code = source(`js/${file}`);
        return /\bgameState\s*=(?!=)/.test(code) ||
          /\bgameState\s*(?:===|!==)\s*["'](?!undefined)/.test(code);
      });

    expect(offenders).toEqual([]);
  });

  it("keeps event presentation reactions out of gameplay emitters", () => {
    const forbidden = {
      "js/projectiles.js": [
        "comboPopups.push",
        "spawnHitBurst",
        "sndCombo(",
        "sndComboHit",
        "tutorialOnCombo",
      ],
      "js/player.js": [
        "comboPopups.push",
        "sndPickup",
        "recordRiskyBonusPickup",
        "tutorialOnBonusPicked",
        "spawnConfetti",
        "sndWin(",
      ],
      "js/run.js": ["spawnConfetti", "sndWin("],
    };

    const offenders = [];
    for (const [file, tokens] of Object.entries(forbidden)) {
      const code = source(file);
      for (const token of tokens) {
        if (code.includes(token)) offenders.push(`${file}: ${token}`);
      }
    }

    expect(offenders).toEqual([]);
  });

  it("keeps state transition metadata and validation behind setGameState", () => {
    const offenders = readdirSync(join(ROOT, "js"))
      .filter(file => file.endsWith(".js") && file !== "game-state.js" && file !== "game.js")
      .filter(file => source(`js/${file}`).includes("transitionGameState("));

    expect(offenders).toEqual([]);
    expect(source("js/game.js").match(/transitionGameState\(/g)).toHaveLength(1);
  });

  it("keeps local telemetry bounded and free of storage or network writes", () => {
    const telemetry = source("js/session-telemetry.js");
    for (const forbidden of ["localStorage", "fetch(", "XMLHttpRequest", "sendBeacon", "WebSocket"]) {
      expect(telemetry).not.toContain(forbidden);
    }
    expect(telemetry).toContain("BoundedRingBuffer");
  });

  it("does not serialize or snapshot telemetry in the hot update path", () => {
    const game = source("js/game.js");
    const updateBody = game.slice(game.indexOf("function update()"), game.indexOf("// ===== ИГРОВОЙ ЦИКЛ"));
    expect(updateBody).not.toContain("sessionTelemetry.");
    expect(updateBody).not.toContain("JSON.stringify");
  });
});
