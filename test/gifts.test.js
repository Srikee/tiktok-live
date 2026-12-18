import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeGift,matchesGift} from '../gifts.js';
test('ignore incomplete streak',()=>assert.equal(normalizeGift({giftType:1,repeatEnd:false}),null));
test('normalize nested event',()=>{const g=normalizeGift({user:{nickname:'A',uniqueId:'a',profilePictureUrl:'https://example.com/a.jpg'},giftId:5655,giftName:'Rose',giftType:1,repeatEnd:true,repeatCount:3});assert.equal(g.name,'A');assert.equal(g.count,3);assert.equal(g.avatar,'https://example.com/a.jpg');assert.equal(matchesGift(g,'rose'),true);assert.equal(matchesGift(g,'5655'),true);assert.equal(matchesGift(g,'Lion'),false);});
test('flat events and unsafe URLs',()=>{const g=normalizeGift({nickname:'B',giftName:'Rose',profilePictureUrl:'javascript:bad'});assert.equal(g.name,'B');assert.equal(g.avatar,'');assert.equal(matchesGift(g,''),true);});

test('v3 gift sender URLs survive a connector protobuf round trip', async () => {
 const {WebcastGiftMessage, User, ImageModel} = await import('tiktok-live-connector');
 const blank = type => type.decode(new Uint8Array());
 const picture = (...urlList) => ({...blank(ImageModel), urlList});
 const medium = 'https://img.example.org/profile.webp?sig=a%2Bb%2FC%3D&expires=42&k=a&k=b';
 const thumb = 'https://small.example.org/profile.webp';
 const large = 'https://large.example.org/profile.jpeg';
 const message = blank(WebcastGiftMessage);
 message.user = {...blank(User), avatarMedium:picture(medium, medium), avatarThumb:picture(thumb), avatarLarge:picture(large)};
 message.toUser = {...blank(User), avatarMedium:picture('https://example.org/host.jpg')};
 const decoded = WebcastGiftMessage.decode(WebcastGiftMessage.encode(message).finish());
 const gift = normalizeGift(decoded);
 assert.equal(gift.avatar, medium);
 assert.deepEqual(gift.avatarAlternates, [thumb, large]);
});

test('skip unusable CDN entries and limit unique URLs to three', () => {
 const good = ['a','b','c','d'].map(id => 'https://example.org/' + id);
 const gift = normalizeGift({user:{avatarThumb:{urlList:[
  null, '', 'https://', 'javascript:bad', 'http://example.org/x',
  'https://user:pass@example.org/x', ...good
 ]}}});
 assert.equal(gift.avatar, good[0]);
 assert.deepEqual(gift.avatarAlternates, good.slice(1,3));
});

test('legacy image and URL fields still work when the primary list is empty', () => {
 const url = 'https://example.org/a.jpg';
 for (const user of [
  {avatarThumb:{urlList:[], url_list:[url]}}, {avatarThumb:{urls:[url]}},
  {avatarThumb:{url}}, {userDetails:{profilePictureUrls:url}}, {profilePictureUrl:url}
 ]) {
  const gift = normalizeGift({user});
  assert.equal(gift.avatar,url);
  assert.equal(gift.avatarAlternates,undefined);
 }
 assert.equal(normalizeGift({user:{profilePictureUrl:'javascript:bad'}, profilePictureUrl:url}).avatar,url);
});
