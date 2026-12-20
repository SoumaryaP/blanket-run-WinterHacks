import { test } from "node:test";
import assert from "node:assert/strict";
import { totals, percent, surveySummary, recentDays, centreCsv } from "../src/utils/analytics.js";

test("Net stock accounts for a transfer once and behaves with empty centres",()=>{
  const centres = [
    { received:6, reserved:0, distributed:2, available:4 },
    { received:4, reserved:3, distributed:1, available:0 }
  ];
  assert.deepEqual(totals(centres),{received:10, reserved:3, distributed:3, available:4});
  assert.equal(percent(3,10),30);
  assert.equal(percent(0,0),0);
  assert.equal(totals([]).received,0);
});

test("Waiting households exclude fulfilled, held and pending tickets and released stock counts again",()=>{
  const records = ["A","B","C","D","E"].map((code,i)=>({code,requested:i+1,status:i===4?"PENDING_REVIEW":"APPROVED"}));
  const tickets = ["RESERVED","DISTRIBUTED","RELEASED"].map((status,i)=>({code:records[i].code,status}));
  const s=surveySummary(records,tickets);
  assert.deepEqual([s.pending,s.approved,s.waiting,s.needed],[1,4,2,7]);
});

test("Daily counts follow Kolkata midnight and fill missing days",()=>{
  const rows = ["2026-12-31T18:29:59Z","2026-12-31T18:30:00Z","invalid"].map(createdAt=>({createdAt}));
  const days=recentDays(surveySummary(rows,[]).daily,7,Date.parse("2027-01-01T01:00:00Z"));
  assert.deepEqual(days.map(x=>x.count),[0,0,0,0,0,1,1]);
  assert.equal(recentDays({},30,Date.now()).length,30);
});

test("Centre CSV quotes names and excludes sensitive fields",()=>{
  const csv=centreCsv([{name:'=Test, "site"',type:"Collection",received:4,distributed:0,reserved:0,available:4,incoming:0,outgoing:0,reservation:"PRIVATE"}]);
  assert.ok(csv.includes("'=Test"));
  assert.ok(csv.includes('""site""'));
  assert.ok(!csv.includes("PRIVATE"));
});
