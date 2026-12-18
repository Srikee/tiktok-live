import { randomUUID } from 'node:crypto';

// v3 gift events supply a list of CDN URLs per size. Keep the original
// signed strings, including the query order and escaping, for the browser.
function senderPictures(user, event) {
 const urls = new Set();
 const images = [user.avatarMedium, user.avatarThumb, user.avatarLarge];
 const sources = images.flatMap(image => [image?.urlList, image?.url_list, image?.urls, image?.url]);
 sources.push(user.profilePictureUrl, event.profilePictureUrl, user.userDetails?.profilePictureUrls);
 for (const source of sources) {
  for (const value of Array.isArray(source) ? source : [source]) {
   if (typeof value !== 'string') continue;
   const url = value.trim();
   if (!/^https:\/\//i.test(url) || !URL.canParse(url)) continue;
   const {username, password} = new URL(url);
   if (username || password) continue;
   urls.add(url);
   if (urls.size === 3) return [...urls];
  }
 }
 return [...urls];
}

export function normalizeGift(d = {}) {
 const u = d.user || d;
 const g = d.gift || d.extendedGiftInfo || {};
 const type = Number(d.giftType ?? g.giftType ?? g.type ?? g.gift_type);
 const end = d.repeatEnd ?? g.repeatEnd ?? g.repeat_end;
 if (type === 1 && ![true,1,'1'].includes(end)) return null;
 const [avatar = '', ...avatarAlternates] = senderPictures(u, d);
 return {
  id: randomUUID(), source:'live', messageId: String(d.common?.msgId ?? d.msgId ?? d.messageId ?? ''),
  name: String(u.nickname || u.uniqueId || u.displayId || 'Guest').slice(0,60),
  username:String(u.uniqueId || u.displayId || '').slice(0,100),
  avatar, ...(avatarAlternates.length ? {avatarAlternates} : {}),
  gift: String(d.giftName || g.name || d.extendedGiftInfo?.name || 'Gift').slice(0,80),
  giftId:String(d.giftId ?? g.id ?? g.gift_id ?? ''),
  count:Math.max(1,Math.min(9999,Number(d.repeatCount ?? g.repeat_count ?? 1)||1))
 };
}
export function matchesGift(item, filter) {
 const terms=String(filter||'').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
 return !terms.length || terms.some(s=>s===item.gift.toLowerCase()||s===item.giftId);
}
