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
});
