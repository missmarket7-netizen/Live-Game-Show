const text = (...values) => {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
    if (typeof value === "bigint") return value.toString();
  }
  return "";
};

function firstUrl(value) {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    for (const entry of value) {
      const url = firstUrl(entry);
      if (url) return url;
    }
    return "";
  }
  if (value && typeof value === "object") {
    return firstUrl(value.urlList) || firstUrl(value.urls) || firstUrl(value.url) || firstUrl(value.uri);
  }
  return "";
}

function positiveCount(...values) {
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  }
  return 1;
}

export function liveUserFromEvent(event = {}) {
  const user = event.user || {};
  const uniqueId = text(
    user.displayId,
    user.uniqueId,
    event.uniqueId,
    event.userId,
    user.idStr,
    user.id
  );
  return {
    name: text(user.nickname, user.nickName, user.displayId, event.nickname, event.uniqueId, "مشاهد"),
    uniqueId,
    avatar: firstUrl(user.profilePicture)
      || firstUrl(user.avatarLarge)
      || firstUrl(user.avatarMedium)
      || text(user.profilePictureUrl, user.avatarUrl, event.profilePictureUrl, event.avatar)
  };
}

export function liveChatFromEvent(event = {}) {
  return {
    ...liveUserFromEvent(event),
    comment: text(event.content, event.comment, event.message, event.text)
  };
}

export function liveGiftFromEvent(event = {}) {
  const gift = event.gift || {};
  const details = event.giftDetails || {};
  const extended = event.extendedGiftInfo || {};
  const giftId = text(event.giftId, gift.id, gift.giftId, details.giftId);
  const giftName = text(
    gift.name,
    details.name,
    details.giftName,
    extended.name,
    event.giftName,
    giftId ? `هدية ${giftId}` : ""
  );
  const count = positiveCount(event.repeatCount, event.comboCount, event.giftCount);
  const unitDiamonds = Number(
    gift.diamondCount
      ?? details.diamondCount
      ?? extended.diamondCount
      ?? event.diamondCount
      ?? 0
  );
  const diamonds = Number.isFinite(unitDiamonds) && unitDiamonds > 0 ? unitDiamonds * count : 0;

  return {
    ...liveUserFromEvent(event),
    gift: giftName,
    giftKey: giftName.toLocaleLowerCase(),
    giftId,
    count,
    diamonds
  };
}

export function isIntermediateGiftStreak(event = {}) {
  const giftType = Number(
    event.gift?.type
      ?? event.giftDetails?.giftType
      ?? event.extendedGiftInfo?.type
  );
  const repeatEnd = Number(event.repeatEnd ?? event.gift?.repeatEnd ?? event.giftDetails?.repeatEnd);
  return giftType === 1 && repeatEnd !== 1;
}

export function liveViewerCountFromEvent(event = {}) {
  const value = Number(event.totalUser ?? event.totalUserCount ?? event.viewerCount ?? event.count);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
}

export function liveErrorCode(error) {
  const source = error?.exception || error?.error || error?.cause || error;
  const name = String(source?.name || source?.constructor?.name || "").toLowerCase();
  const message = String(source?.message || (typeof source === "string" ? source : "")).toLowerCase();
  const value = `${name} ${message}`;

  if (/signature.*rate|rate.*limit|too many requests|\b429\b/.test(value)) return "FREE_SIGN_RATE_LIMIT";
  if (/useroffline|stream.*offline|not live|live.*ended|room not found/.test(value)) return "LIVE_OFFLINE";
  if (/invaliduniqueid|invalid.*username|creator.*not found/.test(value)) return "INVALID_USERNAME";
  if (/invalid.*api.?key|api.?key.*(?:invalid|unauthori[sz]ed)|\b401\b|\b403\b/.test(value)) return "EULER_AUTH_ERROR";
  if (/euler.*(?:quota|limit)|(?:quota|limit).*euler|too many.*(?:connection|websocket)/.test(value)) return "EULER_LIMIT";
  if (/authenticatedwebsocket|session.*cookie|cookie.*session|\b401\b|\b403\b/.test(value)) return "AUTH_REQUIRED";
  if (/signapierror|signature.*missing|signing|signature/.test(value)) return "SIGN_PROVIDER_ERROR";
  if (/timeout|econn|socket|network|dns|fetch failed|handshake/.test(value)) return "NETWORK_ERROR";
  return "CONNECT_FAILED";
}
