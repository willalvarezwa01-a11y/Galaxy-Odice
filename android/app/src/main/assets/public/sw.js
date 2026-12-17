/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "850d5d7f05502563d0baabe07f508e41"
  }, {
    "url": "pwa-512x512.png",
    "revision": "969478a5a62213df6c249e3cd4dc67dd"
  }, {
    "url": "pwa-192x192.png",
    "revision": "fa6c6386e71ae984f3a2942f3f0a1dbe"
  }, {
    "url": "og-banner.png",
    "revision": "76e91af77a75d1ebc4cd8b9a419e0bc6"
  }, {
    "url": "index.html",
    "revision": "ded83805e718600a185cbd7235f6bf1e"
  }, {
    "url": "icon.svg",
    "revision": "21bd365101bcce4846ae014d314fc7d6"
  }, {
    "url": "favicon.ico",
    "revision": "7faf73011762ae29982471bde9eba024"
  }, {
    "url": "favicon-32x32.png",
    "revision": "61f2003c0a08bb9f98d10559dfb7a174"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "06374d4f3544b27934d3f6486f7e5e33"
  }, {
    "url": "src/assets/images/odisea_game_logo_1797456711205.jpg",
    "revision": "942a08a4215aba26a476b6dee5086e25"
  }, {
    "url": "src/assets/images/odisea_app_icon_1797456711860.jpg",
    "revision": "285dbcbc31cd5922a91b3d910b7ff6f8"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/index-MATimqjv.css",
    "revision": null
  }, {
    "url": "assets/index-BE4YI7Eq.js",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261217_072556_GitHub_778c8b75.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "06374d4f3544b27934d3f6486f7e5e33"
  }, {
    "url": "favicon-32x32.png",
    "revision": "61f2003c0a08bb9f98d10559dfb7a174"
  }, {
    "url": "favicon.ico",
    "revision": "7faf73011762ae29982471bde9eba024"
  }, {
    "url": "icon.svg",
    "revision": "21bd365101bcce4846ae014d314fc7d6"
  }, {
    "url": "og-banner.png",
    "revision": "76e91af77a75d1ebc4cd8b9a419e0bc6"
  }, {
    "url": "pwa-192x192.png",
    "revision": "fa6c6386e71ae984f3a2942f3f0a1dbe"
  }, {
    "url": "pwa-512x512.png",
    "revision": "969478a5a62213df6c249e3cd4dc67dd"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "850d5d7f05502563d0baabe07f508e41"
  }, {
    "url": "manifest.webmanifest",
    "revision": "297023ab2d2bd2cd821466eebcd08961"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
