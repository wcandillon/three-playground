import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { preview } from "vite";

const previews = process.argv.includes("--previews");
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({ channel: process.env.CHANNEL });

try {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 600 },
    reducedMotion: "reduce",
  });
  if (process.argv.includes("--webgl")) {
    await page.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
  }
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("https://retine.dev/**", (route) => {
    errors.push("Unexpected Retine request from an automated browser");
    return route.abort();
  });
  if (previews) {
    await page.route("**/previews/*.webp", (route) => route.fulfill({ status: 204 }));
  }
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForSelector("#loading[hidden]", { state: "attached" });
  assert.equal(await page.textContent("#fps"), "Paused");
  assert.equal(await page.locator("[data-retine-dock]").count(), 0);
  const backend = await page.textContent("#backend");
  assert.ok(["WebGPU", "WebGL 2"].includes(backend));
  if (process.argv.includes("--webgl")) assert.equal(backend, "WebGL 2");
  console.log("Rendered with", backend);

  const links = await page.locator(".example").all();
  assert.ok(links.length > 0);
  for (const link of links) {
    const id = (await link.getAttribute("href")).slice(1);
    await link.click();
    await page.waitForSelector(`a[href="#${id}"][aria-current]`);
    assert.ok((await page.getAttribute("#code", "href")).endsWith("/" + id + ".ts"));
    console.log(await page.textContent("h1"));
    if (previews) {
      await page.click("#expand");
      await page.waitForFunction(() => document.querySelector("canvas").height === innerHeight);
      // Wait for the resized WebGPU surface to present before sampling it.
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      // Capture the canvas and its contact shadow, leaving the interface out.
      const png = await page.screenshot({ style: "#tools, #pager { visibility: hidden }" });
      const webp = await page.evaluate(async (src) => {
        const image = new Image();
        image.src = "data:image/png;base64," + src;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 512;
        canvas.height = 300;
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, 0, 0, 512, 300);
        return canvas.toDataURL("image/webp", 0.92).split(",")[1];
      }, png.toString("base64"));
      await writeFile("public/previews/" + id + ".webp", Buffer.from(webp, "base64"));
      await page.keyboard.press("Escape");
    }
    await page.click("#tune");
    await page.locator("#parameter").press("ArrowRight");
    assert.equal(await page.textContent("#value"), "51%");
    await page.click("#reset");
    assert.equal(await page.textContent("#value"), "50%");
    await page.keyboard.press("Escape");
  }
  await page.keyboard.press("ArrowRight");
  await page.waitForURL("**/" + (await links[0].getAttribute("href")));
  // The same paging controls should wrap with the strip visible and hidden.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click("#previous");
  await page.waitForURL("**/" + (await links.at(-1).getAttribute("href")));
  await page.click("#expand");
  await page.click("#next");
  await page.waitForURL("**/" + (await links[0].getAttribute("href")));
  await page.keyboard.press("Escape");
  await page.waitForSelector("#list:visible");
  await page.waitForFunction(() => {
    const current = document.querySelector("#list a[aria-current]");
    const bounds = current.getBoundingClientRect();
    return (
      current === current.parentElement.firstElementChild &&
      bounds.left >= 0 &&
      bounds.right <= innerWidth
    );
  });
  await page.click("#play");
  await page.waitForFunction(() => /^\d+ FPS$/.test(document.querySelector("#fps").textContent));
  assert.deepEqual(errors, []);

  // Pose as a visitor and intercept the reports, so nothing reaches the project.
  const all = [];
  async function visit(setup) {
    const visitor = await browser.newPage({ viewport: { width: 1024, height: 600 } });
    await visitor.addInitScript(() =>
      Object.defineProperty(navigator, "webdriver", { value: false }),
    );
    if (setup) await visitor.addInitScript(setup);
    const reports = [];
    await visitor.route("https://retine.dev/**", (route) => {
      const report = JSON.parse(route.request().postData());
      reports.push(report);
      all.push(report);
      return route.fulfill({ json: {}, headers: { "access-control-allow-origin": "*" } });
    });
    const until = async (condition, what) => {
      for (let i = 0; i < 100; i++) {
        if (condition()) return;
        await visitor.waitForTimeout(100);
      }
      assert.fail("Timed out waiting for " + what);
    };
    return { visitor, reports, until };
  }

  if (backend === "WebGPU" && !previews) {
    const { visitor, reports, until } = await visit();
    visitor.on("pageerror", (error) => errors.push(error.message));
    visitor.on("console", (message) => {
      if (["error", "warning"].includes(message.type())) errors.push(message.text());
    });
    const captures = () => reports.flatMap((report) => report.captures ?? []);
    await visitor.goto(server.resolvedUrls.local[0]);
    const labels = [];
    for (const link of links) {
      const id = (await link.getAttribute("href")).slice(1);
      labels.push(id);
      await visitor.click(`a[href="#${id}"]`);
      await until(() => captures().some(({ label }) => label === id), "the capture of " + id);
    }
    // Returning to a scene must not capture it again.
    await visitor.click(`a[href="#${labels[0]}"]`);
    await visitor.waitForTimeout(2000);
    assert.deepEqual(
      captures().map(({ label }) => label),
      labels,
    );
    for (const { width, height } of captures()) assert.deepEqual([width, height], [512, 300]);
    const { session } = reports.find((report) => report.session);
    assert.equal(session.status, "ok");
    assert.ok(session.features.length > 0);
    assert.ok(Object.keys(session.limits).length > 0);
    assert.equal(session.renderer, "three");
    assert.ok(reports.every((report) => report.fallback === undefined && !report.events));
    // Timings wait for the next report or for the page to hide.
    await visitor.evaluate(() => dispatchEvent(new Event("pagehide")));
    await until(() => reports.some((report) => report.samples?.frameMs), "frame timings");
    const samples = Object.assign({}, ...reports.map((report) => report.samples));
    for (const name of ["shaderMs", "pipelineMs"]) assert.ok(samples[name]?.length > 0, name);
    assert.deepEqual(errors, []);
    console.log("Reported", session.features.length, "features and", labels.length, "captures");
    for (const [name, values] of Object.entries(samples)) console.log(" ", name, values.join(" "));
    await visitor.close();
  }

  // A session without WebGPU must say why, and what the visitor saw instead.
  if (!previews) {
    const refusals = [
      {
        name: "no API",
        setup: () => Object.defineProperty(navigator, "gpu", { value: undefined }),
        status: "no-webgpu",
      },
      {
        name: "no adapter",
        setup: () => (GPU.prototype.requestAdapter = async () => null),
        status: "no-adapter",
        outcome: "null",
      },
      {
        name: "rejected adapter",
        setup: () =>
          (GPU.prototype.requestAdapter = async () => {
            throw new DOMException("Denied", "OperationError");
          }),
        status: "no-adapter",
        outcome: "rejected",
      },
      {
        name: "rejected device",
        setup: () =>
          (GPUAdapter.prototype.requestDevice = async () => {
            throw new DOMException("Out of luck", "OperationError");
          }),
        status: "ok",
        outcome: "adapter",
        event: "request-device",
      },
    ];
    for (const { name, setup, status, outcome, event } of refusals) {
      if (backend !== "WebGPU" && outcome) continue;
      const { visitor, reports, until } = await visit(setup);
      await visitor.goto(server.resolvedUrls.local[0]);
      await until(() => reports.some((report) => report.fallback === "webgl2"), name);
      if (event) {
        const reported = () => reports.flatMap((report) => report.events ?? []);
        await until(() => reported().some(({ type }) => type === event), event);
      }
      const { session } = reports.find((report) => report.session);
      assert.equal(session.status, status, name);
      assert.equal(session.adapterRequest?.outcome, outcome, name);
      assert.ok(session.platform.libraries.three, name);
      await visitor.close();
      console.log("Reported a WebGL 2 fallback after", name);
    }
    // Three.js catches pipeline errors. Each one must still be reported, once.
    if (backend === "WebGPU") {
      const { visitor, reports, until } = await visit(() => {
        for (const name of ["createRenderPipeline", "createRenderPipelineAsync"]) {
          const create = GPUDevice.prototype[name];
          GPUDevice.prototype[name] = function (descriptor) {
            const vertex = { ...descriptor.vertex, entryPoint: "missing" + name };
            return create.call(this, { ...descriptor, vertex });
          };
        }
      });
      await visitor.goto(server.resolvedUrls.local[0]);
      const errorsWith = (text) =>
        reports.flatMap((r) => r.events ?? []).filter(({ message }) => message.includes(text));
      for (const name of ["createRenderPipeline", "createRenderPipelineAsync"]) {
        const text = "missing" + name + '"';
        await until(() => errorsWith(text).some(({ type }) => type === "pipeline"), name);
        assert.ok(errorsWith(text).every(({ state }) => state.backend));
      }
      const asynchronous = errorsWith('missingcreateRenderPipelineAsync"');
      assert.ok(asynchronous.every(({ message }) => !message.startsWith("THREE.")));
      await visitor.close();
      console.log("Reported pipeline errors");
    }
    if (process.env.REPORTS) await writeFile(process.env.REPORTS, JSON.stringify(all));
  }
} finally {
  await browser.close();
  await server.close();
}
