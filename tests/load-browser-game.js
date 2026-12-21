export async function loadBrowserGame() {
  // Используем тот же список classic-скриптов, порядок и версии, что в игре.
  const html = await (await fetch("index.html")).text();
  const page = new DOMParser().parseFromString(html, "text/html");
  for (const tag of page.querySelectorAll("script[src]")) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = tag.getAttribute("src");
      script.onload = resolve;
      script.onerror = reject;
      document.body.appendChild(script);
    });
  }
  await import(new URL("js/game-bootstrap.js", document.baseURI));
  await Promise.all([catImage.decode(), masterImage.decode(), lifeImage.decode()]);
}
