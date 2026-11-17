// Limits on the background's privileged fetch (image inlining, video frames).

import { describe, it, expect } from 'vitest';
import { isFetchAllowed, isPrivateHost, readCapped, sniffImageType } from '@/background/fetch-guard';

describe('isPrivateHost', () => {
  it('recognises loopback, link-local and private ranges', () => {
    for (const host of ['localhost', 'app.localhost', '127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255',
      '192.168.1.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '[::1]', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1',
      'printer.local', 'nas.lan']) {
      expect(isPrivateHost(host), host).toBe(true);
    }
  });

  it('leaves public hosts alone', () => {
    for (const host of ['example.com', '8.8.8.8', '172.32.0.1', '192.169.1.1', 'localhost.example.com', '2606:4700::1111']) {
      expect(isPrivateHost(host), host).toBe(false);
    }
  });
});

describe('isFetchAllowed', () => {
  const PUBLIC_PAGE = 'https://news.example.com/story';

  it('refuses a private address named by a public page', () => {
    expect(isFetchAllowed('http://192.168.1.1/admin.png', PUBLIC_PAGE)).toBe(false);
    expect(isFetchAllowed('http://localhost:8080/x.png', PUBLIC_PAGE)).toBe(false);
    expect(isFetchAllowed('http://169.254.169.254/latest/meta-data', PUBLIC_PAGE)).toBe(false);
    expect(isFetchAllowed('http://localhost:8080/x.png', undefined)).toBe(false);
  });

  it('allows public addresses, and private ones for a page that is itself local', () => {
    expect(isFetchAllowed('https://cdn.example.com/a.jpg', PUBLIC_PAGE)).toBe(true);
    expect(isFetchAllowed('http://127.0.0.1:4173/a.jpg', 'http://127.0.0.1:4173/fixture.html')).toBe(true);
  });

  it('refuses anything that is not http(s)', () => {
    expect(isFetchAllowed('file:///etc/passwd', PUBLIC_PAGE)).toBe(false);
    expect(isFetchAllowed('data:image/png;base64,AAAA', PUBLIC_PAGE)).toBe(false);
    expect(isFetchAllowed('chrome-extension://abc/x.png', PUBLIC_PAGE)).toBe(false);
  });
});

describe('sniffImageType', () => {
  it('names an image by its leading bytes', () => {
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe('image/png');
    expect(sniffImageType(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
  });

  it('rejects text and markup', () => {
    expect(sniffImageType(new TextEncoder().encode('<!doctype html><html>'))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode('{"secret":"value"}'))).toBeNull();
  });
});

describe('readCapped', () => {
  const streamOf = (chunks: number[]) => new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      for (const size of chunks) controller.enqueue(new Uint8Array(size));
      controller.close();
    },
  }));

  it('returns the whole body when it fits', async () => {
    expect((await readCapped(streamOf([10, 20]), 100))?.byteLength).toBe(30);
  });

  it('gives up once the body passes the cap', async () => {
    expect(await readCapped(streamOf([60, 60, 60]), 100)).toBeNull();
  });
});
