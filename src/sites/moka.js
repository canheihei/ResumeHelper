(function registerMokaAdapter(global) {
  if (!global.ResumeSiteAdapters) {
    return;
  }

  function isMokaHost(hostname) {
    return /(^|\.)mokahr\.com$/i.test(hostname) || hostname.indexOf("mokahr") !== -1;
  }

  function safeParseJson(raw) {
    try {
      return JSON.parse(raw);
    } catch (error) {
      return null;
    }
  }

  function getTurboApplyData() {
    if (global.TurboApply && global.TurboApply.data) {
      return global.TurboApply.data;
    }
    const initDataNode = document.getElementById("init-data");
    if (!initDataNode) {
      return null;
    }
    return safeParseJson(initDataNode.value);
  }

  function createContext() {
    const turboApplyData = getTurboApplyData();
    const jobs = Array.isArray(turboApplyData && turboApplyData.jobs) ? turboApplyData.jobs : [];
    const groupedLocations = Array.isArray(turboApplyData && turboApplyData.jobsGroupedByLocation)
      ? turboApplyData.jobsGroupedByLocation
      : [];

    return {
      platform: "moka",
      extraFieldAliases: {
        "basic.name": ["候选人姓名", "真实姓名", "中文姓名"],
        "basic.phone": ["手机", "联系手机", "中国大陆手机号", "手机号码"],
        "basic.email": ["联系邮箱", "邮箱地址", "QQ邮箱"],
        "basic.wechat": ["微信", "微信号", "WeChat"],
        "education.school": ["学校名称", "毕业院校", "院校名称"],
        "education.degree": ["最高学历", "学历", "学位"],
        "education.major": ["所学专业", "专业名称"],
        "education.graduationYear": ["毕业时间", "毕业年月", "毕业日期"],
        "job.targetRole": ["投递职位", "申请岗位", "岗位名称", "职位名称", "志愿职位"],
        "job.firstChoiceRole": ["第一志愿", "第一志愿岗位", "第一志愿职位"],
        "job.secondChoiceRole": ["第二志愿", "第二志愿岗位", "第二志愿职位"],
        "job.targetCity": ["意向地点", "工作城市", "工作地点", "工作地"],
        "job.recommenderCode": ["内推码", "推荐码", "推荐人邀请码", "员工内推码"],
        "profile.summary": ["自我评价", "个人优势", "补充说明"],
        "profile.projects": ["项目经历", "项目经验", "项目描述"],
        "profile.skills": ["技能特长", "专业技能"]
      },
      metadata: {
        pageTitle: turboApplyData && turboApplyData.pageTitle ? turboApplyData.pageTitle : document.title,
        orgId: turboApplyData && turboApplyData.org ? turboApplyData.org.id : null,
        siteId: turboApplyData && turboApplyData.siteId ? turboApplyData.siteId : null,
        siteName: turboApplyData && turboApplyData.org ? turboApplyData.org.displayName : null,
        jobCount: turboApplyData && turboApplyData.jobStats ? turboApplyData.jobStats.total : jobs.length,
        workCities: groupedLocations.map((item) => item.label).join(" / ")
      }
    };
  }

  global.ResumeSiteAdapters.registerAdapter({
    name: "moka",
    priority: 100,
    matches(hostname) {
      return isMokaHost(hostname) || Boolean(getTurboApplyData());
    },
    resolveRoot(root) {
      return document.querySelector("#app") || root || document;
    },
    async createContext() {
      return createContext();
    }
  });
})(window);
