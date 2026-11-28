const test = require('node:test');
const assert = require('node:assert/strict');
const {isFullSettlement} = require('../src/utils/fullPayment');
test('accepts exact total and legacy outstanding amount only',()=>{assert.equal(isFullSettlement(1000,1000),true);assert.equal(isFullSettlement(500,1000),false);assert.equal(isFullSettlement(1001,1000),false);assert.equal(isFullSettlement(500,500),true);assert.equal(isFullSettlement(0,0),false);assert.equal(isFullSettlement(100.001,100),false);assert.equal(isFullSettlement('499.99','499.99'),true);});
