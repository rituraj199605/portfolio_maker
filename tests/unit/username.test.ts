// U10: username regex + reserved-list parity with the SQL migration
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  RESERVED_USERNAMES,
  isValidUsername,
  isReservedUsername,
  localUsernameStatus,
  suggestUsername,
} from "../../src/core/model/username";

const __dirname = dirname(fileURLToPath(import.meta.url));
const migration = readFileSync(
  join(__dirname, "../../supabase/migrations/0001_init.sql"),
  "utf8"
);

describe("U10 username rules", () => {
  it("regex matches valid and rejects invalid", () => {
    expect(isValidUsername("alex")).toBe(true);
    expect(isValidUsername("alex-morgan")).toBe(true);
    expect(isValidUsername("a1")).toBe(false); // too short
    expect(isValidUsername("-alex")).toBe(false);
    expect(isValidUsername("alex-")).toBe(false);
    expect(isValidUsername("al--ex")).toBe(false);
    expect(isValidUsername("Alex")).toBe(false); // uppercase
    expect(isValidUsername("a".repeat(31))).toBe(false);
    expect(isValidUsername("a".repeat(30))).toBe(true);
  });

  it("reserved list flags reserved names", () => {
    expect(isReservedUsername("admin")).toBe(true);
    expect(isReservedUsername("editor")).toBe(true);
    expect(isReservedUsername("alex")).toBe(false);
    expect(localUsernameStatus("admin")).toBe("reserved");
    expect(localUsernameStatus("alex")).toBe("ok");
    expect(localUsernameStatus("al--ex")).toBe("invalid");
  });

  it("reserved list is in parity with the migration array", () => {
    const m = /is_reserved_username[\s\S]*?array\[([\s\S]*?)\]::text\[\]/.exec(migration);
    expect(m).toBeTruthy();
    const sqlNames = Array.from(m![1].matchAll(/'([^']+)'/g)).map((x) => x[1]);
    expect(new Set(sqlNames)).toEqual(new Set(RESERVED_USERNAMES));
    expect(sqlNames.length).toBe(RESERVED_USERNAMES.length);
  });

  it("suggestUsername produces a valid username", () => {
    expect(isValidUsername(suggestUsername("Alex Morgan"))).toBe(true);
    expect(isValidUsername(suggestUsername("X"))).toBe(true);
    expect(isValidUsername(suggestUsername("!!!"))).toBe(true);
  });
});
