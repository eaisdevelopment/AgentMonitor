"use strict";

import assert from "node:assert/strict";

import { quotaResetPresentation } from "../../src/features/command/quotaPresentation.ts";

assert.deepEqual(quotaResetPresentation("2026-10-07T12:34:56Z", "exact"), {
  dateTime: "2026-10-07T12:34:56Z",
  label: "Resets",
  precision: "exact",
});
assert.deepEqual(quotaResetPresentation(null, "unknown"), {
  dateTime: null,
  label: "Reset not reported",
  precision: "unknown",
});
assert.deepEqual(quotaResetPresentation("not-a-timestamp", "estimated"), {
  dateTime: null,
  label: "Reset not reported",
  precision: "estimated",
});

console.log("QUOTA RESET PRESENTATION PURE: PASSED");

// Historical measurements must not become current capacity or sorting input.
const { currentRemainingPercentage } = await import("../../src/features/command/quotaPresentation.ts");
const observed = { availability: "available", value: { coefficient: "97", scale: 0, unit: "percent" }, precision: "rounded" };
assert.deepEqual(currentRemainingPercentage(observed, "fresh", false), { label: "97%", value: 97 });
assert.equal(currentRemainingPercentage(observed, "stale", false), null);
assert.equal(currentRemainingPercentage(observed, "unknown", false), null);
assert.equal(currentRemainingPercentage(observed, "conflicted", false), null);
assert.equal(currentRemainingPercentage(observed, "fresh", true), null);
assert.equal(currentRemainingPercentage({ ...observed, availability: "stale" }, "fresh", false), null);
assert.deepEqual(currentRemainingPercentage({ ...observed, value: { ...observed.value, coefficient: "0" } }, "fresh", false), { label: "0%", value: 0 });
console.log("CURRENT QUOTA PRESENTATION PURE: PASSED");
