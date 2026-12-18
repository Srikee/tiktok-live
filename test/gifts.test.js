import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeGift,matchesGift} from '../gifts.js';
test('ignore incomplete streak',()=>assert.equal(normalizeGift({giftType:1,repeatEnd:false}),null));
test('normalize nested event',()=>{const g=normalizeGift({user:{nickname:'A',uniqueId:'a',profilePictureUrl:'https://example.com/a.jpg'},giftId:5655,giftName:'Rose',giftType:1,repeatEnd:true,repeatCount:3});assert.equal(g.name,'A');assert.equal(g.count,3);assert.equal(g.avatar,'https://example.com/a.jpg');assert.equal(matchesGift(g,'rose'),true);assert.equal(matchesGift(g,'5655'),true);assert.equal(matchesGift(g,'Lion'),false);});
test('flat events and unsafe URLs',()=>{const g=normalizeGift({nickname:'B',giftName:'Rose',profilePictureUrl:'javascript:bad'});assert.equal(g.name,'B');assert.equal(g.avatar,'');assert.equal(matchesGift(g,''),true);});
