import { describe, expect, it } from "vitest";
import {
  TRIAL_DAYS,
  MONTHLY_PRICE_KURUS,
  addMonthsUTC,
  accessUntil,
  daysUntil,
  extendOneMonth,
  hasAccess,
  subscriptionState,
  trialEndFrom,
} from "@/lib/subscription";
import {
  isSubscriptionExpired,
  type AuthContext,
} from "@/server/auth/permissions";

const d = (iso: string) => new Date(iso);
const NOW = d("2026-12-06T10:00:00Z");

describe("abonelik", () => {
  it("fiyat ve deneme süresi", () => {
    expect(MONTHLY_PRICE_KURUS).toBe(24_999);
    expect(TRIAL_DAYS).toBe(7);
    expect(trialEndFrom(NOW)).toEqual(d("2026-12-13T10:00:00Z"));
  });

  it("deneme sürerken TRIAL, kalan gün yukarı yuvarlanır", () => {
    const s = { trialEndsAt: d("2026-12-08T09:00:00Z"), paidUntil: null };
    expect(subscriptionState(s, NOW)).toEqual({
      status: "TRIAL",
      endsAt: s.trialEndsAt,
      daysLeft: 2,
    });
    expect(hasAccess(s, NOW)).toBe(true);
  });

  it("deneme bitti, ödeme yok → EXPIRED; tam bitiş anında da erişim yok", () => {
    const s = { trialEndsAt: d("2026-12-01T00:00:00Z"), paidUntil: null };
    expect(subscriptionState(s, NOW)).toMatchObject({
      status: "EXPIRED",
      daysLeft: 0,
    });
    expect(hasAccess({ trialEndsAt: NOW, paidUntil: null }, NOW)).toBe(false);
  });

  it("ödenmiş süre denemeden uzunsa erişim ona göre; ACTIVE", () => {
    const s = {
      trialEndsAt: d("2026-12-01T00:00:00Z"),
      paidUntil: d("2027-12-01T00:00:00Z"),
    };
    expect(accessUntil(s)).toEqual(s.paidUntil);
    expect(subscriptionState(s, NOW).status).toBe("ACTIVE");
  });

  it("ödeme süresi dolmuşsa EXPIRED", () => {
    const s = {
      trialEndsAt: d("2025-01-01T00:00:00Z"),
      paidUntil: d("2026-11-30T00:00:00Z"),
    };
    expect(subscriptionState(s, NOW).status).toBe("EXPIRED");
  });

  it("1 ay uzatma: deneme günleri yanmaz, kalan süre korunur, bitmişse bugünden başlar", () => {
    expect(
      extendOneMonth(
        { trialEndsAt: d("2026-12-10T00:00:00Z"), paidUntil: null },
        NOW,
      ),
    ).toEqual(d("2027-01-10T00:00:00Z"));
    expect(
      extendOneMonth(
        {
          trialEndsAt: d("2026-01-01T00:00:00Z"),
          paidUntil: d("2027-03-01T00:00:00Z"),
        },
        NOW,
      ),
    ).toEqual(d("2027-04-01T00:00:00Z"));
    expect(
      extendOneMonth(
        { trialEndsAt: d("2026-01-01T00:00:00Z"), paidUntil: null },
        NOW,
      ),
    ).toEqual(d("2027-01-06T10:00:00Z"));
  });

  it("ay sonu taşmaz: 31 Ocak + 1 ay = 28 Şubat, artık yılda 29", () => {
    expect(addMonthsUTC(d("2027-01-31T12:00:00Z"), 1)).toEqual(
      d("2027-02-28T12:00:00Z"),
    );
    expect(addMonthsUTC(d("2028-01-31T12:00:00Z"), 1)).toEqual(
      d("2028-02-29T12:00:00Z"),
    );
    expect(addMonthsUTC(d("2026-12-15T00:00:00Z"), 1)).toEqual(
      d("2027-01-15T00:00:00Z"),
    );
  });

  it("daysUntil geçmiş tarih için 0", () => {
    expect(daysUntil(d("2026-01-01T00:00:00Z"), NOW)).toBe(0);
  });

  it("isSubscriptionExpired: süper yönetici ve bilgisiz bağlam hiçbir zaman kilitlenmez", () => {
    const base: AuthContext = {
      userId: "u",
      name: "n",
      email: "e",
      isSuperAdmin: false,
      restaurantId: "r",
      restaurantName: "R",
      memberships: [],
    };
    expect(
      isSubscriptionExpired(
        { ...base, accessUntil: d("2026-12-01T00:00:00Z") },
        NOW,
      ),
    ).toBe(true);
    expect(
      isSubscriptionExpired(
        { ...base, accessUntil: d("2026-12-31T00:00:00Z") },
        NOW,
      ),
    ).toBe(false);
    expect(isSubscriptionExpired(base, NOW)).toBe(false);
    expect(
      isSubscriptionExpired(
        { ...base, isSuperAdmin: true, accessUntil: d("2026-12-01T00:00:00Z") },
        NOW,
      ),
    ).toBe(false);
  });
});
