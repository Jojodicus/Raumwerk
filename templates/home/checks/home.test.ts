import { expect, test } from "vitest";
import { audit, describe } from "../../../src/core/audit.ts";
import { apartment } from "../../../src/rooms/assembly.ts";
test("no flickering surfaces or colliding objects", () => {
  expect(audit(apartment).map(describe)).toEqual([]);
});
