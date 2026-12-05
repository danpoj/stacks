<a href="https://stacks.danpoj.site" target="_blank" rel="noopener noreferrer"><img src=".github/assets/og-image.png" alt="Stacks — The web technology profiler" width="400" /></a>

**The web technology profiler.** Enter a URL to uncover the frameworks, hosting, analytics and CDNs behind any site. Detection runs against thousands of [webappanalyzer](https://github.com/enthec/webappanalyzer) fingerprints, matched across HTML, headers, cookies and DNS.

The same analysis is available as a public REST API.

## Chrome extension

The server only sees a site's first HTML response, so it misses scripts added after load and can be stopped by bot protection. The extension in [`extension/`](extension) analyzes the page you already have open instead. It sends the rendered DOM, loaded script URLs, XHR hosts, JavaScript globals and response headers to `POST /api/stack`, which matches them against the same fingerprints, including the `js` and `xhr` rules the server can't use on its own.

```sh
cd extension
bun install
bun run dev    # hot-reloading build in extension/output/chrome-mv3-dev, using the local API at localhost:3000
bun run build  # production build in extension/output/chrome-mv3, using stacks.danpoj.site
bun run zip    # zip for the Chrome Web Store
```

To try a build in your own Chrome, open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and pick `extension/output/chrome-mv3`. Set `WXT_API_URL` to point the extension at another server.

## License

Stacks is licensed under the [GNU General Public License v3.0](LICENSE).

Technology fingerprints and icons come from [enthec/webappanalyzer](https://github.com/enthec/webappanalyzer), also licensed under GPL-3.0. Technology names and logos are trademarks of their respective owners. Stacks is not affiliated with Wappalyzer or Enthec.
