import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { JOBS } from "./jobRuns";

describe("envíos programados", () => {
  it("cada uno de la lista anota su corrida con esa misma clave", () => {
    for (const job of JOBS) {
      const source = readFileSync(new URL(`../../supabase/functions/${job}/index.ts`, import.meta.url), "utf8");
      expect(source).toContain(`withRunLog("${job}"`);
    }
  });
});
