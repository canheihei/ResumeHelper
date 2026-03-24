(function initSiteAdapters(global) {
  const adapters = [];

  function getCurrentAdapter() {
    const hostname = global.location.hostname;
    return adapters.find((adapter) => adapter.matches(hostname)) || adapters[adapters.length - 1];
  }

  async function run(profile, root) {
    const adapter = getCurrentAdapter();
    const documentRoot = root || document;
    const formRoot = adapter.resolveRoot ? adapter.resolveRoot(documentRoot) : documentRoot;
    const siteContext = adapter.createContext
      ? await adapter.createContext({ root: formRoot, document: documentRoot, profile })
      : {};

    const result = adapter.run
      ? await adapter.run({
        profile,
        root: formRoot,
        document: documentRoot,
        siteContext,
        engine: global.ResumeAutofill
      })
      : await global.ResumeAutofill.fillForm(profile, formRoot, {
        adapterName: adapter.name,
        siteContext
      });

    return {
      adapter: adapter.name,
      siteMetadata: siteContext && siteContext.metadata ? siteContext.metadata : null,
      ...result
    };
  }

  function registerAdapter(adapter) {
    adapters.push({
      priority: 0,
      ...adapter
    });
    adapters.sort((left, right) => (right.priority || 0) - (left.priority || 0));
  }

  registerAdapter({
    name: "generic",
    priority: -1000,
    matches: () => true,
    createContext: async () => ({
      platform: "generic"
    })
  });

  global.ResumeSiteAdapters = {
    run,
    registerAdapter
  };
})(window);
