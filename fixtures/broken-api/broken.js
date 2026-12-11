// A handler file that fails to load, a moment after the server has started.
await new Promise((done) => setTimeout(done, 200));
throw new Error("broken handler file");
