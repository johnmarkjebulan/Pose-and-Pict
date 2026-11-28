const originalPhotos = {
  candid: "candid-smooch.jpg", smooch: "candid-smooch.jpg", "linked in": "linkedin-tangled.jpg", "tangled up": "linkedin-tangled.jpg", "bum up": "bumup-flex.jpg", "flex ur tog": "bumup-flex.jpg", "group hug": "group-hug-threshold.jpg", threshold: "group-hug-threshold.jpg", "making a wish": "wish-maternity.jpg", "hold the belly": "wish-maternity.jpg",
};
export const isLegacyFlyer = src => /(?:\/studio-media\/(?:packages\/|packages-|promo-))/.test(String(src || ""));
export function packagePhoto(pkg) {
  const fallback = originalPhotos[String(pkg?.name || "").trim().toLowerCase()];
  return pkg?.image_data || pkg?.image_url || (fallback ? `/studio-media/packages/${fallback}` : "");
}
