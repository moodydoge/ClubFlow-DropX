import type { NavGroup } from "@/types";
import {
  Briefcase,
  ClipboardList,
  FilePlus2,
  GraduationCap,
  Home,
  Megaphone,
  Sparkles,
} from "lucide-react";

export const navigation: NavGroup[] = [
  {
    label: "首页",
    items: [{ title: "工作台首页", href: "/workspace", icon: Home }],
  },
  {
    label: "活动前·准备",
    items: [
      { title: "新建活动", href: "/workspace/new", icon: FilePlus2 },
      { title: "活动概览", href: "/workspace/overview", icon: ClipboardList },
    ],
  },
  {
    label: "活动中·运营",
    items: [
      { title: "智能策划", href: "/workspace/plan", icon: Sparkles },
      { title: "执行管理", href: "/workspace/execution", icon: Briefcase },
      { title: "宣传运营", href: "/workspace/publicity", icon: Megaphone },
    ],
  },
  {
    label: "活动后·交付",
    items: [{ title: "活动复盘", href: "/workspace/review", icon: GraduationCap }],
  },
];
