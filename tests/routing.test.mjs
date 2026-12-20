import { test } from "node:test";
import assert from "node:assert/strict";
import { allocateBlankets } from "../src/utils/allocation.js";
import { byDistance, pointFor, validPoint } from "../src/utils/geography.js";
import { blanketCounts } from "../src/utils/blanketCounts.js";

const site = (id, available, latitude, type = "Both") => ({id,name:id,available,type,latitude,longitude:88});
const home = (code, requested, latitude, score=80) => ({code,requested,latitude,longitude:88,
  score,status:"APPROVED",createdAt:"2026-12-01"});
const sites=[site("a",1,22),site("b",5,23),site("pool",10,22,"Collection")];
const rows=[home("HH-001",5,22),home("HH-002",4,23)];
const plan=(list=rows,centres=sites,pool=true,households=[])=>allocateBlankets(list,{centres,households},pool);

test("location is resolved at allocation time without fixed sites",()=>{
  assert.equal(pointFor({name:"Howrah"}),undefined);
  assert.equal(validPoint(91,88),false);
  assert.equal(byDistance(pointFor(rows[0]),sites)[0].id,"a");
  const location=home("HH-900",2,24);
  assert.equal(plan([location]).allocated[0].centreId,"b");
  assert.equal(plan([location],[...sites,site("new",0,24)]).allocated[0].centreId,"new");
  assert.equal(plan([location],[site("other",5,24),site("new",6,20)]).allocated[0].centreId,"other");
  assert.equal(plan([location],[]).waitlisted.length,1);
});

test("transfers protect local demand, combine multiple sources and exclude existing reservations",()=>{
  const p=plan(rows,[sites[0],sites[1],site("pool",3,22,"Collection")]);
  assert.equal(p.totalAllocated,9);
  assert.equal(p.totalTransferred,4);
  assert.deepEqual(p.transfers,[{from:"pool",to:"a",qty:3},{from:"b",to:"a",qty:1}]);
  assert.equal(p.allocated[1].sources.length,0);
  assert.equal(sites[0].available,1);
  assert.equal(plan(rows,sites,true,[{code:"HH-001"}]).totalTransferred,0);
  assert.equal(plan(rows,sites,false).allocated[0].centreId,"b");
  assert.equal(plan(rows,sites,false).totalTransferred,0);
});

test("priority, whole requests, approval and legacy named sites",()=>{
  const list=[...rows,home("HH-003",4,22,99),{...home("HH-004",1,23),status:"REJECTED"},
    {...home("HH-005",1,23),status:"PENDING_REVIEW"}];
  const p=plan(list,sites.slice(0,2));
  assert.deepEqual(p.allocated.map(h=>h.code),["HH-003"]);
  assert.equal(p.waitlisted.length,2);
  assert.equal(plan([{...rows[0],latitude:undefined,centre:"b"}]).allocated[0].centreId,"b");
});

test("QR uses required and reserved counts and blocks mismatches",()=>{
  for(const [r,s] of [[{qty:3},{}],[{},{requested:3}],[{quantity:"3"},{requested:3}]]){
    assert.deepEqual(blanketCounts(r,s),{quantity:3,requested:3});
  }
  for(const qty of [0,-1,"3.5","abc",4,true])assert.throws(()=>blanketCounts({qty},{requested:3}));
  assert.throws(()=>blanketCounts({},{}));
});
