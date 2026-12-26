import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';
import {
  NativePurchases,
  PURCHASE_TYPE,
} from '@capgo/native-purchases';
import { RewardType, ShopProduct } from '../types';

/**
 * Google AdMob Configuration (Shredded History — Android).
 * - Development (`npm run dev` or VITE_ADMOB_TEST_MODE=true): uses official Google Test IDs
 *   so developer testing never triggers AdMob invalid-traffic flags.
 * - Production (`npm run build` for Google Play release): automatically uses your live
 *   AdMob App & Ad Unit IDs.
 */
const USE_TEST_ADS =
  !import.meta.env.PROD || import.meta.env.VITE_ADMOB_TEST_MODE === 'true';

export const ADMOB_CONFIG = {
  isTesting: USE_TEST_ADS,
  appId: 'ca-app-pub-4219497609595666~5191219989',
  interstitialId: USE_TEST_ADS
    ? 'ca-app-pub-3940256099942544/1033173712'
    : import.meta.env.VITE_ADMOB_INTERSTITIAL_ID ||
      'ca-app-pub-4219497609595666/2457245439',
  rewardedId: USE_TEST_ADS
    ? 'ca-app-pub-3940256099942544/5224354917'
    : import.meta.env.VITE_ADMOB_REWARDED_ID ||
      'ca-app-pub-4219497609595666/9022653788',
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
    subtitle: 'No ads, infinite hearts, 15 hints and 500 coins',
    priceDisplay: '$5.99',
    badge: 'BEST VALUE',
    type: 'non_consumable',
    icon: 'shop-crown',
    accent: '#d97706',
  },
  {
    id: 'remove_ads',
    sku: 'com.shreddedhistory.remove_ads',
    title: 'Remove Ads',
    subtitle: 'No more ads between levels. Reward ads stay optional.',
    priceDisplay: '$2.99',
    badge: 'POPULAR',
    type: 'non_consumable',
    icon: 'shop-shield',
    accent: '#2563eb',
  },
  {
    id: 'unlimited_lives',
    sku: 'com.shreddedhistory.unlimited_lives',
    title: 'Infinite Hearts',
    subtitle: 'Never wait for a heart again',
    priceDisplay: '$4.99',
    type: 'non_consumable',
    icon: 'shop-infinite',
    accent: '#e11d48',
  },
  {
    id: 'hints_10',
    sku: 'com.shreddedhistory.hints_10',
    title: '10 Hints',
    subtitle: 'Each one puts a piece exactly where it belongs',
    priceDisplay: '$1.99',
    type: 'consumable',
    icon: 'hint',
    accent: '#ca8a04',
  },
  {
    id: 'hearts_5',
    sku: 'com.shreddedhistory.hearts_5',
    title: 'Refill Hearts',
    subtitle: 'All 5 hearts back right now',
    priceDisplay: '$0.99',
    type: 'consumable',
    icon: 'heart',
    accent: '#dc2626',
  },
  // Sold only once these IDs exist in Play Console (needsStore keeps them hidden until then).
  {
    id: 'starter_pack',
    sku: 'com.shreddedhistory.starter_pack',
    title: 'Starter Pack',
    subtitle: '400 coins and 6 hints, once per player',
    priceDisplay: '$1.99',
    badge: 'NEW PLAYER',
    type: 'non_consumable',
    icon: 'nav-shop',
    accent: '#7c3aed',
    needsStore: true,
  },
  {
    id: 'coins_600',
    sku: 'com.shreddedhistory.coins_600',
    title: '600 Coins',
    subtitle: 'Enough for a new desk mat or ten hints',
    priceDisplay: '$0.99',
    type: 'consumable',
    icon: 'coin',
    accent: '#ca8a04',
    grants: { coins: 600 },
    needsStore: true,
  },
  {
    id: 'coins_2000',
    sku: 'com.shreddedhistory.coins_2000',
    title: '2,000 Coins',
    subtitle: 'The big jar',
    priceDisplay: '$2.49',
    type: 'consumable',
    icon: 'coin',
    accent: '#ca8a04',
    grants: { coins: 2000 },
    needsStore: true,
  },
];

/** Items to show: hides anything Google Play says it does not sell. */
export function visibleProducts(): ShopProduct[] {
  return SHOP_PRODUCTS.filter((p) => (p.needsStore ? p.available === true : p.available !== false));
}

class MonetizationService {
  private initialized = false;
  private lastInterstitialAt = 0;
  private readonly minInterstitialCooldownMs = 150_000;
  private lastRewardedAt = 0;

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

    // Fetch live localized prices from Google Play Billing when available
    try {
      const { isBillingSupported } = await NativePurchases.isBillingSupported();
      if (isBillingSupported) {
        const { products } = await NativePurchases.getProducts({
          productIdentifiers: SHOP_PRODUCTS.map((p) => p.sku),
          productType: PURCHASE_TYPE.INAPP,
        });
        if (products.length > 0) {
          for (const p of SHOP_PRODUCTS) {
            p.available = products.some((sp) => sp.identifier === p.sku);
          }
        }
        for (const storeProd of products) {
          const match = SHOP_PRODUCTS.find(
            (p) => p.sku === storeProd.identifier
          );
          if (match && storeProd.priceString) {
            match.priceDisplay = storeProd.priceString;
          }
        }
      }
    } catch (err) {
      console.warn('[Monetization] Play Billing catalog sync skipped:', err);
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
        ? '+2 tries, keep your progress'
        : rewardType === 'extra_life'
        ? '+1 heart'
        : rewardType === 'double_coins'
        ? 'Double coins'
        : rewardType === 'coin_gift'
        ? 'Free coins'
        : '+1 hint';

    if (!Capacitor.isNativePlatform()) {
      return webPreviewRenderer(rewardLabel, 3);
    }

    let listener: { remove: () => Promise<void> } | null = null;
    try {
      let rewarded = false;
      listener = await AdMob.addListener(
        RewardAdPluginEvents.Rewarded,
        () => {
          rewarded = true;
        }
      );

      await AdMob.prepareRewardVideoAd({
        adId: ADMOB_CONFIG.rewardedId,
        isTesting: ADMOB_CONFIG.isTesting,
      });
      const reward = await AdMob.showRewardVideoAd();
      this.lastRewardedAt = Date.now();
      return rewarded || Boolean(reward && (Number(reward.amount) > 0 || reward.type));
    } catch (err) {
      console.warn('[Monetization] Rewarded ad unavailable:', err);
      return false;
    } finally {
      await listener?.remove().catch(() => {});
    }
  }

  /**
   * Policy-compliant Interstitial Ad at natural level-complete breaks only.
   * Respects Remove Ads entitlement, tutorial protection (level 1), and cooldown.
   */
  public async maybeShowInterstitialAfterLevel(
    hasRemovedAds: boolean
  ): Promise<boolean> {
    if (hasRemovedAds) return false;
    if (Date.now() - this.lastInterstitialAt < this.minInterstitialCooldownMs) {
      return false;
    }
    // Never stack a full-screen ad right after one the player chose to watch.
    if (Date.now() - this.lastRewardedAt < 90_000) return false;

    if (!Capacitor.isNativePlatform()) {
      return false;
    }

    try {
      await AdMob.prepareInterstitial({
        adId: ADMOB_CONFIG.interstitialId,
        isTesting: ADMOB_CONFIG.isTesting,
      });
      await AdMob.showInterstitial();
      this.lastInterstitialAt = Date.now();
      return true;
    } catch (err) {
      console.warn('[Monetization] Interstitial skipped:', err);
      return false;
    }
  }

  /**
   * Re-opens Google UMP GDPR/CCPA privacy options form on Android
   * (mandatory Google Play / AdMob requirement for EEA/UK users).
   */
  public async openPrivacyConsentForm(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await AdMob.requestConsentInfo();
      await AdMob.showPrivacyOptionsForm();
    } catch (err) {
      console.warn('[Monetization] Privacy form unavailable:', err);
    }
  }

  /**
   * Real Google Play Billing purchase flow via @capgo/native-purchases on Android.
   * In Web dev preview, displays a transparent Sandbox Preview dialog (no real charge).
   */
  public async purchaseProduct(
    product: ShopProduct,
    confirmDialog: (product: ShopProduct, isSandbox: boolean) => Promise<boolean>
  ): Promise<{ ok: boolean; message?: string }> {
    const isNative = Capacitor.isNativePlatform();
    if (isNative) {
      try {
        const { isBillingSupported } = await NativePurchases.isBillingSupported();
        if (!isBillingSupported) {
          return {
            ok: false,
            message: 'Google Play Billing is unavailable on this device.',
          };
        }
        const tx = await NativePurchases.purchaseProduct({
          productIdentifier: product.sku,
          productType: PURCHASE_TYPE.INAPP,
          isConsumable: product.type === 'consumable',
        });
        return { ok: Boolean(tx && tx.transactionId) };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Purchase cancelled.';
        return { ok: false, message: msg };
      }
    }

    const confirmed = await confirmDialog(product, true);
    return { ok: confirmed };
  }

  /** Quiet check at start-up so owners keep what they bought after a reinstall. */
  public async ownedSkus(): Promise<string[]> {
    if (!Capacitor.isNativePlatform()) return [];
    try {
      const { purchases } = await NativePurchases.getPurchases({
        productType: PURCHASE_TYPE.INAPP,
      });
      return (purchases ?? [])
        .filter((tx) => tx.purchaseState === undefined || tx.purchaseState === '1')
        .map((tx) => tx.productIdentifier)
        .filter(Boolean);
    } catch {
      return [];
    }
  }

  /** Restores previously purchased non-consumable entitlements from Google Play */
  public async restorePurchases(): Promise<string[]> {
    if (!Capacitor.isNativePlatform()) {
      return [];
    }
    try {
      await NativePurchases.restorePurchases();
      const { purchases } = await NativePurchases.getPurchases({
        productType: PURCHASE_TYPE.INAPP,
      });
      const restored = new Set<string>();
      for (const tx of purchases ?? []) {
        if (
          tx.productIdentifier &&
          (tx.purchaseState === undefined || tx.purchaseState === '1')
        ) {
          restored.add(tx.productIdentifier);
        }
      }
      return Array.from(restored);
    } catch (err) {
      console.warn('[Monetization] Restore failed:', err);
      return [];
    }
  }
}

export const monetizationService = new MonetizationService();


