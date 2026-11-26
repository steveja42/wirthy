// The landing page (/): section nav that follows the scroll, and the compact hero.
// The page scrolls inside `.landing`, not the window, so scrolling is driven on that element.
//
// Screenshots land in test-output/ for human review of the layout.

import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(process.cwd(), 'test-output');
mkdirSync(OUT, { recursive: true });

const LABELS = ['Overview', 'The extension', 'Explore', 'Roadmap', 'Privacy'];

const navLink = (page: Page, label: string) =>
  page.locator('.landing-nav-link', { hasText: new RegExp(`^${label}$`) });

/** Scroll the page's own scroller so `id` sits just under the sticky bars. */
async function scrollSectionToTop(page: Page, id: string) {
  await page.evaluate((sectionId) => {
    const root = document.querySelector('.landing') as HTMLElement;
    const nav = document.querySelector('.landing-nav') as HTMLElement;
    const el = document.getElementById(sectionId) as HTMLElement;
    root.scrollTop += el.getBoundingClientRect().top - nav.getBoundingClientRect().bottom;
  }, id);
}

test.describe('landing page', () => {
  test('section nav highlights the section being read', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await expect(page.locator('.landing-nav-link')).toHaveText(LABELS);
    await expect(navLink(page, 'Overview')).toHaveAttribute('aria-current', 'true');
    await page.screenshot({ path: join(OUT, 'landing-desktop-top.png') });

    await scrollSectionToTop(page, 'explore');
    await expect(navLink(page, 'Explore')).toHaveAttribute('aria-current', 'true');
    await expect(navLink(page, 'Overview')).not.toHaveAttribute('aria-current', 'true');
    await expect(page.locator('.landing-nav-link[aria-current="true"]')).toHaveCount(1);
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(OUT, 'landing-desktop-explore.png') });

    await scrollSectionToTop(page, 'extension');
    await expect(navLink(page, 'The extension')).toHaveAttribute('aria-current', 'true');
  });

  test('clicking a heading scrolls its section under the sticky bars', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await navLink(page, 'Roadmap').click();
    await expect(navLink(page, 'Roadmap')).toHaveAttribute('aria-current', 'true');
    await expect(page).toHaveURL(/#roadmap$/);
    // The section starts at the nav's bottom edge, not hidden behind it.
    await expect.poll(async () => page.evaluate(() => {
      const nav = document.querySelector('.landing-nav') as HTMLElement;
      const el = document.getElementById('roadmap') as HTMLElement;
      return Math.abs(el.getBoundingClientRect().top - nav.getBoundingClientRect().bottom);
    })).toBeLessThan(3);

    // The last section is too short to reach the top; the page bottom selects it.
    await navLink(page, 'Privacy').click();
    await expect(navLink(page, 'Privacy')).toHaveAttribute('aria-current', 'true');

    await navLink(page, 'Overview').click();
    await expect(navLink(page, 'Overview')).toHaveAttribute('aria-current', 'true');
    await expect.poll(() => page.evaluate(() => document.querySelector('.landing')!.scrollTop)).toBe(0);
  });

  test('a #section link opens on that section', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#explore');
    await expect(navLink(page, 'Explore')).toHaveAttribute('aria-current', 'true');
  });

  test('the logo is small and the sticky bars stay in place', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const mark = await page.locator('.landing-hero-mark').boundingBox();
    expect(mark!.width).toBeLessThanOrEqual(80);
    expect(mark!.height).toBeLessThanOrEqual(80);

    await scrollSectionToTop(page, 'roadmap');
    const bar = await page.locator('.topbar').boundingBox();
    const nav = await page.locator('.landing-nav').boundingBox();
    expect(bar!.y).toBe(0);
    expect(Math.abs(nav!.y - bar!.height)).toBeLessThan(1);
  });

  test('phone width: no sideways page scroll, nav still tracks', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await page.goto('/');

    const overflow = await page.evaluate(() => {
      const root = document.querySelector('.landing') as HTMLElement;
      return root.scrollWidth - root.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: join(OUT, 'landing-phone-top.png') });

    await scrollSectionToTop(page, 'privacy');
    await page.evaluate(() => {
      const root = document.querySelector('.landing') as HTMLElement;
      root.scrollTop = root.scrollHeight;
    });
    await expect(navLink(page, 'Privacy')).toHaveAttribute('aria-current', 'true');
    await expect(navLink(page, 'Privacy')).toBeInViewport();
    await page.screenshot({ path: join(OUT, 'landing-phone-bottom.png') });
  });

  test('the brand in the top bar goes to the landing page', async ({ page }) => {
    await page.goto('/explore');
    await page.getByRole('link', { name: 'Wirthy — Home' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('#overview')).toBeVisible();
  });

  test('feed deep links are still forwarded to /explore', async ({ page }) => {
    await page.goto('/?popover=1');
    await expect(page).toHaveURL(/\/explore\?popover=1/);
  });

  test('dark theme follows the OS, and a Settings choice overrides it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const html = page.locator('html');
    const bodyBg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await expect(html).toHaveAttribute('data-theme', 'dark');
    expect(await bodyBg()).toBe('rgb(18, 19, 21)');
    await page.screenshot({ path: join(OUT, 'landing-dark-top.png') });
    await scrollSectionToTop(page, 'explore');
    await expect(navLink(page, 'Explore')).toHaveAttribute('aria-current', 'true');
    await page.waitForTimeout(300); // let the underline transition finish
    await page.screenshot({ path: join(OUT, 'landing-dark-explore.png') });

    // An OS switch while the tab is open is followed without a reload.
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(html).toHaveAttribute('data-theme', 'light');

    // An explicit choice beats the OS and survives a reload.
    await page.getByTitle('Settings').click();
    await page.getByRole('radio', { name: 'Dark' }).click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
    await page.waitForTimeout(300); // buttons animate their colours on a theme change
    await page.screenshot({ path: join(OUT, 'settings-dark.png') });
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', 'dark');

    await page.getByTitle('Settings').click();
    await page.getByRole('radio', { name: 'System' }).click();
    await expect(html).toHaveAttribute('data-theme', 'light');
  });

  test('the nav-bar theme button flips the theme and remembers it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    const html = page.locator('html');
    const btn = page.getByRole('button', { name: 'Switch light / dark theme' });

    await expect(html).toHaveAttribute('data-theme', 'light');
    await expect(btn.locator('.theme-icon-moon')).toBeVisible();
    await btn.click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(btn.locator('.theme-icon-sun')).toBeVisible();
    await expect(btn.locator('.theme-icon-moon')).toBeHidden();
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await btn.click();
    await expect(html).toHaveAttribute('data-theme', 'light');
  });

  test('dark theme on Explore', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/explore');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(OUT, 'explore-dark.png') });
  });

  test('the track pages keep their full-size hero', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/l/clipper');
    const art = await page.locator('.hero-art').boundingBox();
    expect(art!.height).toBeGreaterThanOrEqual(460);
  });
});
