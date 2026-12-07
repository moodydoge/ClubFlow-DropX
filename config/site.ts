export const siteConfig = {
  name: "EventFlow",
  description:
    "校园活动智能运营平台 · EventFlow workspace on DropX Admin shell (Next.js 16, React 19, Tailwind CSS v4).",
  version: "1.0.1",
  url: "http://127.0.0.1:3000",
  chineseName: "校园活动智能运营平台",
  author: {
    name: "DataDropX",
    url: "https://datadropx.net",
    email: "hello@datadropx.net",
  },
  developer: {
    name: "DataDropX",
    url: "https://datadropx.net",
  },
  distributor: {
    name: "ThemeWagon",
    url: "https://themewagon.com",
  },
} as const;

// Demo identity shown in the header — not a real login.
export const demoUser = {
  name: "总策划",
  email: "demo@eventflow.local",
  role: "演示身份",
} as const;
