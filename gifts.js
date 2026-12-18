import { randomUUID } from 'node:crypto';
export function normalizeGift(d = {}) {
 const u = d.user || d;
 const g = d.gift || d.extendedGiftInfo || {};
 const type = Number(d.giftType ?? g.giftType ?? g.type ?? g.gift_type);
 const end = d.repeatEnd ?? g.repeatEnd ?? g.repeat_end;
 if (type === 1 && ![true,1,'1'].includes(end)) return null;
 const avatar = u.profilePictureUrl || u.avatarThumb?.urlList?.[0] || u.avatarThumb?.url_list?.[0] || u.avatarThumb?.urls?.[0] || u.avatarThumb?.url || d.profilePictureUrl || '';
 return { id: randomUUID(), source:'live', messageId: String(d.common?.msgId ?? d.msgId ?? d.messageId ?? ''), name: String(u.nickname || u.uniqueId || u.displayId || 'Guest').slice(0,60), username:String(u.uniqueId || u.displayId || '').slice(0,100), avatar: typeof avatar==='string' && /^https:\/\//i.test(avatar)?avatar:'', gift: String(d.giftName || g.name || d.extendedGiftInfo?.name || 'Gift').slice(0,80), giftId:String(d.giftId ?? g.id ?? g.gift_id ?? ''), count:Math.max(1,Math.min(9999,Number(d.repeatCount ?? g.repeat_count ?? 1)||1)) };
}
export function matchesGift(item, filter) {
 const terms=String(filter||'').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
 return !terms.length || terms.some(s=>s===item.gift.toLowerCase()||s===item.giftId);
}
