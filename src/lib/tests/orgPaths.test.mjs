import assert from "node:assert/strict"
import { test } from "node:test"

import { orgPathAllowed, safeDestination } from "../orgPaths.js"

test("the org proxy forwards only the paths the website uses", () => {
  assert.ok(orgPathAllowed("GET", "me"))
  assert.ok(orgPathAllowed("GET", "subjects/economics"))
  assert.ok(orgPathAllowed("GET", "areas/economics"))
  assert.ok(!orgPathAllowed("GET", "groups/3"))
  assert.ok(orgPathAllowed("GET", "classes/12"))
  assert.ok(orgPathAllowed("GET", "classes/12/statistics"))
  assert.ok(orgPathAllowed("POST", "classes/12/members"))
  assert.ok(orgPathAllowed("POST", "classes/12/members/4/remove"))
  assert.ok(orgPathAllowed("PATCH", "announcements/3"))

  assert.ok(!orgPathAllowed("DELETE", "announcements/3"))
  assert.ok(!orgPathAllowed("POST", "classes/12"))
  assert.ok(!orgPathAllowed("GET", "classes/12/../../admin"))
  assert.ok(!orgPathAllowed("GET", "subjects/Economics?x=1"))
  assert.ok(!orgPathAllowed("GET", "classes/abc"))
})

test("after a Canvas launch the browser only goes to a page of this website", () => {
  assert.equal(safeDestination("/classes/7"), "/classes/7")
  assert.equal(safeDestination("/dashboard"), "/dashboard")
  assert.equal(safeDestination("//evil.example/classes/7"), "/dashboard")
  assert.equal(safeDestination("https://evil.example"), "/dashboard")
  assert.equal(safeDestination("/classes/7/../../x"), "/dashboard")
  assert.equal(safeDestination(undefined), "/dashboard")
})
