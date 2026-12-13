import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';
import { RewardType, ShopProduct } from '../types';

/**
 * Official Google AdMob Android TEST Ad Unit IDs.
 * IMPORTANT (Google Play Policy): Always keep test IDs during development.
 * Replace via Vite env vars (VITE_ADMOB_*) ONLY for production release builds.
 */
export const ADMOB_CONFIG = {
  isTesting: import.meta.env.VITE_ADMOB_PRODUCTION !== 'true',
  interstitialId:
    import.meta.env.VITE_ADMOB_INTERSTITIAL_ID ||
    'ca-app-pub-3940256099942544/1033173712',
  rewardedId:
    import.meta.env.VITE_ADMOB_REWARDED_ID ||
    'ca-app-pub-3940256099942544/5224354917',
  /** Minimum 3 minutes between interstitials to comply with Better Ads Standards */
  interstitialCooldownMs: 180_000,
};

/**
 * Google Play Billing SKUs.
 * Configure matching Product IDs in Google Play Console > Monetize > Products.
 */
export const SHOP_PRODUCTS: ShopProduct[] = [
  {
    id: 'archivist_bundle',
    sku: 'com.shreddedhistory.archivist_bundle',
    title: 'Grand Archivist Bundle',
    subtitle: 'Remove Ads + 15 Hints + 500 Gold Coins',
    priceDisplay: '$5.99',
    badge: 'BEST VALUE',
    type: 'non_consumable',
    icon: 'shop-crown',
    accent: '#d97706',
  },
  {
    id: 'remove_ads',
    sku: 'com.shreddedhistory.remove_ads',
    title: 'Remove Interstitial Ads',
    subtitle: 'Uninterrupted restoration forever (optional reward ads stay)',
    priceDisplay: '$2.99',
    badge: 'POPULAR',
    type: 'non_consumable',
    icon: 'shop-shield',
    accent: '#2563eb',
  },
  {
    id: 'unlimited_lives',
    sku: 'com.shreddedhistory.unlimited_lives',
    title: 'Infinite Hearts Pass',
    subtitle: 'Never wait for hearts again — play endlessly',
    priceDisplay: '$4.99',
    type: 'non_consumable',
    icon: 'shop-infinite',
    accent: '#e11d48',
  },
  {
    id: 'hints_10',
    sku: 'com.shreddedhistory.hints_10',
    title: '10 Archivist Hints',
    subtitle: 'Snap tricky shredded strips directly into place',
    priceDisplay: '$1.99',
    type: 'consumable',
    icon: 'hint',
    accent: '#ca8a04',
  },
  {
    id: 'hearts_5',
    sku: 'com.shreddedhistory.hearts_5',
    title: 'Full Hearts Refill',
    subtitle: 'Restore all 5 hearts immediately',
    priceDisplay: '$0.99',
    type: 'consumable',
    icon: 'heart',
    accent: '#dc2626',
  },
];

class MonetizationService {
  private initialized = false;
  private lastInterstitialAt = 0;

  /**
   * Initializes Google AdMob with UMP GDPR/CCPA consent flow on Android.
   * On Web preview, safely runs in sandbox simulation mode.
   */
  public async initialize(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    if (!Capacitor.isNativePlatform()) {
      return;
    }

    try {
      const consentInfo = await AdMob.requestConsentInfo();
      if (
        consentInfo.isConsentFormAvailable &&
        consentInfo.status === AdmobConsentStatus.REQUIRED
      ) {
        await AdMob.showConsentForm();
      }

      await AdMob.initialize({
        initializeForTesting: ADMOB_CONFIG.isTesting,
      });
    } catch (err) {
      console.warn('[Monetization] AdMob init fallback:', err);
    }
  }

  /**
   * Policy-compliant opt-in Rewarded Video Ad.
   * Only returns true when the user watches the ad to completion.
   */
  public async showRewardedAd(
    rewardType: RewardType,
    webPreviewRenderer: (
      label: string,
      seconds: number
    ) => Promise<boolean>
  ): Promise<boolean> {
    const rewardLabel =
      rewardType === 'second_chance'
        ? 'Second Chance (+2 Tries & Keep Progress)'
        : rewardType === 'extra_life'
        ? '+1 Free Heart'
        : '+1 Archivist Hint';

    if (!Capacitor.isNativePlatform()) {
      return webPreviewRenderer(rewardLabel, 3);
    }

    try {
      let rewarded = false;
      const listener = await AdMob.addListener(
        RewardAdPluginEvents.Rewarded,
        () => {
          rewarded = true;
        }
      );

      await AdMob.prepareRewardVideoAd({
        adId: ADMOB_CONFIG.rewardedId,
        isTesting: ADMOB_CONFIG.isTesting,
      });
      await AdMob.showRewardVideoAd();
      await listener.remove();
      return rewarded;
    } catch (err) {
      console.warn('[Monetization] Rewarded ad unavailable:', err);
      return false;
    }
  }

  /**
   * Policy-compliant Interstitial Ad at natural level-complete breaks only.
   * Respects Remove Ads entitlement, tutorial protection (level 1), and cooldown.
   */
  public async maybeShowInterstitialAfterLevel(
    levelNumber: number,
    hasRemovedAds: boolean
  ): Promise<void> {
    if (hasRemovedAds || levelNumber <= 1) return;
    const now = Date.now();
    if (now - this.lastInterstitialAt < ADMOB_CONFIG.interstitialCooldownMs) {
      return;
    }

    if (!Capacitor.isNativePlatform()) {
      this.lastInterstitialAt = now;
      return;
    }

    try {
      await AdMob.prepareInterstitial({
        adId: ADMOB_CONFIG.interstitialId,
        isTesting: ADMOB_CONFIG.isTesting,
      });
      await AdMob.showInterstitial();
      this.lastInterstitialAt = Date.now();
    } catch (err) {
      console.warn('[Monetization] Interstitial skipped:', err);
    }
  }

  /**
   * Re-opens Google UMP GDPR/CCPA privacy options form on Android
   * (mandatory Google Play / AdMob requirement for EEA/UK users).
   */
  public async openPrivacyConsentForm(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      const info = await AdMob.requestConsentInfo();
      if (info.isConsentFormAvailable) {
        await AdMob.showConsentForm();
      }
    } catch (err) {
      console.warn('[Monetization] Privacy form unavailable:', err);
    }
  }

  /**
   * Google Play Billing purchase hook.
   * Policy Compliance: On native Android release, never fake a real-money unlock
   * without Google Play Billing Library v7+ (@capgo/native-purchases or cordova-plugin-purchase).
   * In Web dev preview, clearly displays a Sandbox Preview modal with no real charge.
   */
  public async purchaseProduct(
    product: ShopProduct,
    confirmDialog: (product: ShopProduct, isSandbox: boolean) => Promise<boolean>
  ): Promise<{ ok: boolean; message?: string }> {
    const isNative = Capacitor.isNativePlatform();
    if (isNative) {
      // Production hook: integrate real Google Play Billing plugin here before publishing paid SKUs
      const playBridge = (
        window as unknown as {
          GooglePlayBilling?: { purchase: (sku: string) => Promise<boolean> };
        }
      ).GooglePlayBilling;

      if (playBridge && typeof playBridge.purchase === 'function') {
        const success = await playBridge.purchase(product.sku);
        return { ok: success };
      }

      return {
        ok: false,
        message:
          'Google Play Billing is not yet linked for this build. Use Gold Coins or Rewarded Ads!',
      };
    }

    const confirmed = await confirmDialog(product, true);
    return { ok: confirmed };
  }
}

export const monetizationService = new MonetizationService();
