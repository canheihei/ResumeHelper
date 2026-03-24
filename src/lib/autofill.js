(function initAutofill(global) {
  const MAX_CONTAINER_TEXT_LENGTH = 180;
  const MIN_DETERMINISTIC_SCORE = 70;
  const MIN_LLM_CONFIDENCE = 0.72;
  const FIELD_MATCH_STRATEGIES = [];
  const FALLBACK_MATCH_STRATEGIES = [];
  const CONTROL_FILL_STRATEGIES = [];

  function normalizeText(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace(/[\*\(\)\[\]\{\}:：\-_/\\|,.，。;；"'`~!@#$%^&+=<>?？]/g, "");
  }

  function uniqueTexts(values) {
    return Array.from(new Set(values.filter(Boolean).map((item) => String(item).trim()).filter(Boolean)));
  }

  function wait(ms) {
    return new Promise((resolve) => global.setTimeout(resolve, ms));
  }

  function isVisibleElement(element) {
    if (!(element instanceof HTMLElement)) {
      return false;
    }
    const style = global.getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden";
  }

  function getContainerText(element) {
    const container = element.closest("div, li, td, section, article, form");
    if (!container) {
      return "";
    }
    const text = container.textContent || "";
    return text.trim().slice(0, MAX_CONTAINER_TEXT_LENGTH);
  }

  function getPreviousLabelText(element) {
    const parent = element.parentElement;
    if (!parent) {
      return "";
    }
    const siblings = Array.from(parent.children);
    const index = siblings.indexOf(element);
    if (index <= 0) {
      return "";
    }
    const previous = siblings[index - 1];
    return previous ? previous.textContent || "" : "";
  }

  function getDescriptorParts(element) {
    const parts = [];
    if (element.labels && element.labels.length) {
      Array.from(element.labels).forEach((label) => parts.push(label.textContent || ""));
    }

    const explicitLabel = element.closest("label");
    if (explicitLabel) {
      parts.push(explicitLabel.textContent || "");
    }

    parts.push(getPreviousLabelText(element));
    parts.push(element.getAttribute("aria-label") || "");
    parts.push(element.getAttribute("placeholder") || "");
    parts.push(element.getAttribute("name") || "");
    parts.push(element.getAttribute("id") || "");
    parts.push(element.getAttribute("title") || "");
    parts.push(element.getAttribute("data-name") || "");
    parts.push(element.getAttribute("data-label") || "");
    parts.push(element.getAttribute("data-testid") || "");
    parts.push(getContainerText(element));
    return uniqueTexts(parts);
  }

  function getFieldKind(element) {
    if (element instanceof HTMLInputElement) {
      return "input:" + element.type.toLowerCase();
    }
    if (element instanceof HTMLTextAreaElement) {
      return "textarea";
    }
    if (element instanceof HTMLSelectElement) {
      return "select";
    }
    if (element.isContentEditable) {
      return "contenteditable";
    }
    if (element.getAttribute("role") === "combobox") {
      return "combobox";
    }
    if (element.getAttribute("aria-haspopup") === "listbox") {
      return "listbox-trigger";
    }
    return (element.tagName || "unknown").toLowerCase();
  }

  function isVisibleField(element) {
    if (!(element instanceof HTMLElement)) {
      return false;
    }
    if ("disabled" in element && element.disabled) {
      return false;
    }
    if ("readOnly" in element && element.readOnly) {
      return false;
    }
    if (element instanceof HTMLInputElement && ["hidden", "submit", "button", "reset", "file", "image", "password"].includes(element.type)) {
      return false;
    }
    return isVisibleElement(element);
  }

  function getFormFields(root) {
    const selectors = [
      "input",
      "textarea",
      "select",
      "[role='combobox']",
      "[aria-haspopup='listbox']",
      "[contenteditable='true']"
    ];
    const seen = new Set();
    return selectors
      .flatMap((selector) => Array.from(root.querySelectorAll(selector)))
      .filter((element) => {
        if (seen.has(element)) {
          return false;
        }
        seen.add(element);
        return isVisibleField(element);
      });
  }

  function setNativeValue(element, value) {
    const prototype = Object.getPrototypeOf(element);
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
    if (descriptor && descriptor.set) {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }
  }

  function dispatchCommonEvents(element) {
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    element.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function buildCandidates(profile, siteContext) {
    const extraFieldAliases = siteContext && siteContext.extraFieldAliases ? siteContext.extraFieldAliases : {};
    const baseCandidates = global.ResumeProfileSchema.listProfileValues(profile).map((candidate) => ({
      ...candidate,
      aliases: uniqueTexts(candidate.aliases.concat(extraFieldAliases[candidate.path] || []))
    }));
    const extraCandidates = Array.isArray(siteContext && siteContext.extraCandidates) ? siteContext.extraCandidates : [];
    return baseCandidates.concat(extraCandidates);
  }

  function registerFieldMatchStrategy(strategy) {
    FIELD_MATCH_STRATEGIES.push(strategy);
  }

  function registerFallbackMatchStrategy(strategy) {
    FALLBACK_MATCH_STRATEGIES.push(strategy);
  }

  function registerControlFillStrategy(strategy) {
    CONTROL_FILL_STRATEGIES.push(strategy);
  }

  function scoreCandidate(fieldContext, candidate, fillContext) {
    let score = 0;
    const reasons = [];
    FIELD_MATCH_STRATEGIES.forEach((strategy) => {
      const outcome = strategy.score({
        fieldContext,
        candidate,
        fillContext
      }) || {};
      if (outcome.score) {
        score += outcome.score;
      }
      if (outcome.reason) {
        reasons.push(strategy.name + ": " + outcome.reason);
      }
    });
    return { score, reasons };
  }

  function selectBestCandidate(fieldContext, candidates, usedPaths, fillContext) {
    let best = null;
    candidates.forEach((candidate) => {
      if (usedPaths.has(candidate.path) && !candidate.allowMultiple) {
        return;
      }
      const outcome = scoreCandidate(fieldContext, candidate, fillContext);
      if (outcome.score < MIN_DETERMINISTIC_SCORE) {
        return;
      }
      if (!best || outcome.score > best.score) {
        best = {
          candidate,
          score: outcome.score,
          reasons: outcome.reasons
        };
      }
    });
    return best;
  }

  async function applyCandidate(fieldContext, candidate, meta, fillContext) {
    for (const strategy of CONTROL_FILL_STRATEGIES) {
      if (!strategy.canFill({ element: fieldContext.element, candidate, fillContext })) {
        continue;
      }
      const applied = await strategy.fill({
        element: fieldContext.element,
        candidate,
        fillContext
      });
      if (!applied) {
        continue;
      }
      return {
        path: candidate.path,
        label: candidate.label,
        score: meta.score,
        strategy: meta.strategy,
        controlStrategy: strategy.name,
        reasons: meta.reasons || []
      };
    }
    return null;
  }

  function getFieldContexts(root) {
    return getFormFields(root).map((element, index) => ({
      id: "field-" + index,
      element,
      kind: getFieldKind(element),
      descriptors: getDescriptorParts(element)
    }));
  }

  async function runFallbackStrategies(payload) {
    for (const strategy of FALLBACK_MATCH_STRATEGIES) {
      const result = await strategy.match(payload);
      if (result && Array.isArray(result.matches) && result.matches.length) {
        return result;
      }
      if (result && result.error) {
        return result;
      }
    }
    return {
      matches: [],
      attempted: false,
      error: null
    };
  }

  function createOpenOptionCandidates() {
    const selectors = [
      "[role='option']",
      "[role='treeitem']",
      ".ant-select-item-option",
      ".arco-select-option",
      ".semi-select-option",
      ".t-select-option",
      ".el-select-dropdown__item",
      "li"
    ];
    const seen = new Set();
    return selectors
      .flatMap((selector) => Array.from(document.querySelectorAll(selector)))
      .filter((element) => {
        if (!(element instanceof HTMLElement) || seen.has(element) || !isVisibleElement(element)) {
          return false;
        }
        seen.add(element);
        return Boolean((element.textContent || "").trim());
      });
  }

  function findBestOption(value) {
    const normalizedValue = normalizeText(value);
    const options = createOpenOptionCandidates();
    return options.find((option) => normalizeText(option.textContent) === normalizedValue)
      || options.find((option) => normalizeText(option.textContent).includes(normalizedValue))
      || null;
  }

  registerFieldMatchStrategy({
    name: "descriptor-alias",
    score({ fieldContext, candidate }) {
      let best = 0;
      const normalizedDescriptors = fieldContext.descriptors.map((item) => normalizeText(item));
      candidate.aliases.forEach((alias) => {
        const normalizedAlias = normalizeText(alias);
        normalizedDescriptors.forEach((descriptor) => {
          if (!descriptor || !normalizedAlias) {
            return;
          }
          if (descriptor === normalizedAlias) {
            best = Math.max(best, 120);
            return;
          }
          if (descriptor.includes(normalizedAlias)) {
            best = Math.max(best, 90);
            return;
          }
          if (normalizedAlias.includes(descriptor) && descriptor.length >= 3) {
            best = Math.max(best, 55);
          }
        });
      });
      return {
        score: best
      };
    }
  });

  registerFieldMatchStrategy({
    name: "input-type-hint",
    score({ fieldContext, candidate }) {
      const element = fieldContext.element;
      let score = 0;
      if (element instanceof HTMLInputElement) {
        const type = element.type.toLowerCase();
        if (type === "email" && candidate.path === "basic.email") {
          score += 40;
        }
        if (type === "tel" && candidate.path === "basic.phone") {
          score += 40;
        }
        if (type === "url" && candidate.path.startsWith("links.")) {
          score += 20;
        }
        if (type === "date" && candidate.path === "basic.birthDate") {
          score += 40;
        }
      }
      if (element instanceof HTMLTextAreaElement && candidate.path.startsWith("profile.")) {
        score += 12;
      }
      if (fieldContext.kind === "combobox" && (candidate.path === "job.targetCity" || candidate.path === "job.targetRole")) {
        score += 10;
      }
      return { score };
    }
  });

  registerFieldMatchStrategy({
    name: "site-hint",
    score({ candidate, fillContext }) {
      if (!fillContext.siteContext || !fillContext.siteContext.platform) {
        return { score: 0 };
      }
      if (fillContext.siteContext.platform === "moka" && candidate.path === "job.recommenderCode") {
        return { score: 8, reason: "Moka 校招常见内推字段" };
      }
      return { score: 0 };
    }
  });

  registerFallbackMatchStrategy({
    name: "openai-compatible",
    async match({ fieldContexts, candidates, fillContext, usedPaths }) {
      if (!global.ResumeLlmClient || !global.ResumeStorage) {
        return { matches: [], attempted: false, error: null };
      }

      const settings = await global.ResumeStorage.getAiSettings();
      if (!settings.enabled || !settings.apiKey || !settings.model || !settings.baseUrl) {
        return { matches: [], attempted: false, error: null };
      }

      const availableCandidates = candidates.filter((candidate) => !usedPaths.has(candidate.path) || candidate.allowMultiple);
      if (!fieldContexts.length || !availableCandidates.length) {
        return { matches: [], attempted: false, error: null };
      }

      try {
        const llmResult = await global.ResumeLlmClient.matchFields({
          settings,
          fields: fieldContexts.map((fieldContext) => ({
            kind: fieldContext.kind,
            descriptors: fieldContext.descriptors
          })),
          candidates: availableCandidates,
          siteContext: fillContext.siteContext
        });

        const candidateByPath = new Map(availableCandidates.map((candidate) => [candidate.path, candidate]));
        const matches = (llmResult.mappings || [])
          .map((item) => {
            const fieldContext = fieldContexts[Number(item.fieldIndex) - 1];
            const candidate = candidateByPath.get(item.path);
            if (!fieldContext || !candidate) {
              return null;
            }
            const confidence = Number(item.confidence || 0);
            if (confidence < MIN_LLM_CONFIDENCE) {
              return null;
            }
            return {
              fieldContext,
              candidate,
              score: Math.round(confidence * 100),
              confidence
            };
          })
          .filter(Boolean);

        return {
          matches,
          attempted: true,
          error: null
        };
      } catch (error) {
        return {
          matches: [],
          attempted: true,
          error: error.message
        };
      }
    }
  });

  registerControlFillStrategy({
    name: "native-select",
    canFill({ element }) {
      return element instanceof HTMLSelectElement;
    },
    async fill({ element, candidate }) {
      const normalizedValue = normalizeText(candidate.value);
      const options = Array.from(element.options);
      const matchedOption = options.find((option) => normalizeText(option.textContent) === normalizedValue)
        || options.find((option) => normalizeText(option.value) === normalizedValue)
        || options.find((option) => normalizeText(option.textContent).includes(normalizedValue));
      if (!matchedOption) {
        return false;
      }
      element.value = matchedOption.value;
      element.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
  });

  registerControlFillStrategy({
    name: "native-checkable",
    canFill({ element }) {
      return element instanceof HTMLInputElement && ["radio", "checkbox"].includes(element.type);
    },
    async fill({ element, candidate }) {
      const optionText = [
        element.value,
        element.getAttribute("aria-label"),
        element.id,
        element.closest("label") ? element.closest("label").textContent : ""
      ].join(" ");
      if (!normalizeText(optionText).includes(normalizeText(candidate.value))) {
        return false;
      }
      element.checked = true;
      element.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
  });

  registerControlFillStrategy({
    name: "native-text",
    canFill({ element }) {
      return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
    },
    async fill({ element, candidate }) {
      setNativeValue(element, candidate.value);
      dispatchCommonEvents(element);
      return true;
    }
  });

  registerControlFillStrategy({
    name: "contenteditable",
    canFill({ element }) {
      return element instanceof HTMLElement && element.isContentEditable;
    },
    async fill({ element, candidate }) {
      element.focus();
      element.textContent = candidate.value;
      dispatchCommonEvents(element);
      return true;
    }
  });

  registerControlFillStrategy({
    name: "combobox-option-click",
    canFill({ element }) {
      return element instanceof HTMLElement
        && (
          element.getAttribute("role") === "combobox"
          || element.getAttribute("aria-haspopup") === "listbox"
        );
    },
    async fill({ element, candidate }) {
      const input = element instanceof HTMLInputElement
        ? element
        : element.querySelector("input, textarea, [contenteditable='true']");

      element.click();
      await wait(60);

      if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) {
        input.focus();
        setNativeValue(input, candidate.value);
        dispatchCommonEvents(input);
        await wait(120);
      } else if (input instanceof HTMLElement && input.isContentEditable) {
        input.focus();
        input.textContent = candidate.value;
        dispatchCommonEvents(input);
        await wait(120);
      }

      const option = findBestOption(candidate.value);
      if (option) {
        option.click();
        return true;
      }
      return false;
    }
  });

  async function fillForm(profile, root, options) {
    const formRoot = root || document;
    const fillContext = {
      adapterName: options && options.adapterName ? options.adapterName : "generic",
      siteContext: options && options.siteContext ? options.siteContext : {}
    };
    const candidates = buildCandidates(profile, fillContext.siteContext);
    const fieldContexts = getFieldContexts(formRoot);
    const usedPaths = new Set();
    const matchedFields = [];
    const unresolvedFieldContexts = [];

    for (const fieldContext of fieldContexts) {
      const selected = selectBestCandidate(fieldContext, candidates, usedPaths, fillContext);
      if (!selected) {
        unresolvedFieldContexts.push(fieldContext);
        continue;
      }

      const applied = await applyCandidate(fieldContext, selected.candidate, {
        score: selected.score,
        strategy: "deterministic",
        reasons: selected.reasons
      }, fillContext);

      if (!applied) {
        unresolvedFieldContexts.push(fieldContext);
        continue;
      }

      usedPaths.add(selected.candidate.path);
      matchedFields.push(applied);
    }

    const fallbackResult = await runFallbackStrategies({
      fieldContexts: unresolvedFieldContexts,
      candidates,
      fillContext,
      usedPaths
    });

    if (fallbackResult.matches && fallbackResult.matches.length) {
      for (const match of fallbackResult.matches) {
        if (usedPaths.has(match.candidate.path) && !match.candidate.allowMultiple) {
          continue;
        }
        const applied = await applyCandidate(match.fieldContext, match.candidate, {
          score: match.score,
          strategy: "llm-fallback",
          reasons: ["LLM confidence=" + match.confidence]
        }, fillContext);
        if (!applied) {
          continue;
        }
        usedPaths.add(match.candidate.path);
        matchedFields.push(applied);
      }
    }

    return {
      filledCount: matchedFields.length,
      matchedFields,
      llm: {
        attempted: Boolean(fallbackResult.attempted),
        matchedCount: matchedFields.filter((item) => item.strategy === "llm-fallback").length,
        error: fallbackResult.error || null
      }
    };
  }

  global.ResumeAutofill = {
    normalizeText,
    getDescriptorParts,
    getFormFields,
    fillForm,
    registerFieldMatchStrategy,
    registerFallbackMatchStrategy,
    registerControlFillStrategy
  };
})(window);
