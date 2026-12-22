/* SellerMargin Pro — runtime configuration (edit before publishing) */
var SMS_CONFIG = {
  EXTENSION_NAME: 'SellerMargin Pro',
  VERSION: '1.0.2',
  /*
   * Gumroad license verification (POST https://api.gumroad.com/v2/licenses/verify).
   * Create the "SellerMargin Pro" product on Gumroad, then paste its product_id here
   * (or keep using the permalink). Until a product is configured the extension still
   * runs fully as the free tier, and verification simply reports an invalid key.
   */
  GUMROAD_PRODUCT_ID: 'kq3eA2ori8Fgt7uRmJxEEQ==',
  GUMROAD_PRODUCT_PERMALINK: 'seller-margin-pro',
  GUMROAD_URL: 'https://goodpicklab.gumroad.com/l/seller-margin-pro',
  FREE_CANDIDATE_LIMIT: 5
};
if (typeof module === 'object' && module.exports) module.exports = SMS_CONFIG;
