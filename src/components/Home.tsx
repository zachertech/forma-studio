import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  FlaskConical,
  BookOpen,
  ChartNoAxesCombined,
  CheckCheck,
  Clock3,
  Compass,
  Folder,
  FolderOpen,
  Layers,
  Plus,
  Search,
  Trash2,
  Timer,
  Wallet,
  PanelsTopLeft,
  Shuffle,
  AudioLines,
  SwatchBook,
  Map,
  BookHeart,
  Gamepad2,
  CalendarDays,
  ArrowDown,
  Dumbbell,
  Eye,
  Sparkles,
  SlidersHorizontal,
  CopyPlus,
} from "lucide-react";
import { examples } from "@/lib/examples";
import { makeProject, makeVersion, type Project } from "@/lib/projects";
import { previewSource } from "@/lib/sandbox";
import { Composer, Logo, Modal } from "./UI";
import { Playback } from "./Playback";
import { scenarioFrom } from "@/lib/scenario";
import { Orbit } from "./Orbit";

const starters = [
  { icon: Wallet, title: "个人记账", prompt: examples[0].prompt },
  {
    icon: PanelsTopLeft,
    title: "作品集网站",
    prompt:
      "设计一位独立摄影师的个人作品集网站。用编辑杂志的排版、可筛选的项目画廊和点击展开的作品详情。用自绘 SVG 展示风景。",
  },
  {
    icon: Gamepad2,
    title: "像素游戏",
    prompt:
      "做一款像素风的太空跳跃小游戏，控制宇航员跳过陨石。点击屏幕或按空格跳跃，有星空视差、分数、重玩和本地最高分。",
  },
  {
    icon: ChartNoAxesCombined,
    title: "数据看板",
    prompt:
      "做一个电商数据看板，包含销售趋势、订单数、品类占比和可切换的日期范围。提供能操作的示例数据。",
  },
  {
    icon: BookHeart,
    title: "心情日记",
    prompt:
      "做一个奶油色的心情日记，用不同的表情记录心情，写一句话，在日历里按日期回顾，可以编辑和删除。",
  },
  {
    icon: Map,
    title: "旅行计划",
    prompt:
      "做一个旅行行程规划器，按天添加地点、交通方式、费用和备注。可以调整游览顺序并查看旅行总预算。",
  },
  { icon: Timer, title: "专注时钟", prompt: examples[1].prompt },
  {
    icon: AudioLines,
    title: "音乐工坊",
    prompt:
      "做一个复古电子鼓机，用 Web Audio 合成不同的鼓点。在 16 步音序器里编辑、播放和保存节奏，可以调节速度。",
  },
  { icon: CheckCheck, title: "习惯打卡", prompt: examples[2].prompt },
  {
    icon: Dumbbell,
    title: "运动计划",
    prompt:
      "做一个健身计划应用，可以选择训练日、添加动作、记录重量和次数，展示本周训练量和个人纪录。",
  },
  {
    icon: CalendarDays,
    title: "任务看板",
    prompt:
      "做一个项目任务看板，包含待办、进行中、已完成三列。能拖动卡片、设置优先级、截止日期和搜索。",
  },
  {
    icon: SwatchBook,
    title: "配色工具",
    prompt:
      "创建一个交互配色工具，能生成五色调色板、锁定颜色，查看十六进制色值，把喜欢的配色收藏在本地。",
  },
];
const covers = examples.map((e, i) => previewSource(e.html, {}, "example" + i));
const icons = [
  Wallet,
  Timer,
  CheckCheck,
  SlidersHorizontal,
  AudioLines,
  SwatchBook,
];
// The failure demo runs the same verifier as a generated app. Both
// variants reload successfully, but one cannot read the original record.
const ledger = examples[0].html;
const tourTarget = {
  label: examples[0].name,
  html: ledger,
  previous: ledger,
  incompatible: ledger.replaceAll("'expenses'", "'expenses-v2'"),
  plan: scenarioFrom(ledger)!,
};
type Props = {
  list: Project[];
  open: (p: Project, prompt?: string) => void;
  remove: (p: Project) => void;
  initialMine: boolean;
};
export function Home({ list, open, remove, initialMine }: Props) {
  const [value, change] = useState("");
  const [mine, setMine] = useState(initialMine);
  const [help, setHelp] = useState(false);
  const [deleting, setDeleting] = useState<Project>();
  const [search, setSearch] = useState("");
  const [batch, setBatch] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tour, setTour] = useState(false);
  const [demo, setDemo] = useState<number>();
  const gallery = useRef<HTMLElement>(null);
  const intro = useRef<HTMLElement>(null);
  const previous = useRef({ before: "", full: "" });
  const filtered = list.filter((p) =>
    p.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    function update() {
      try {
        setPaused(
          preference.matches || localStorage.getItem("forma-motion") === "off",
        );
      } catch {
        setPaused(preference.matches);
      }
    }
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    function sync() {
      setTour(location.hash === "#verify");
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  function closeTour() {
    if (location.hash === "#verify")
      history.replaceState(null, "", location.pathname + location.search);
    setTour(false);
  }
  function enter(text: string) {
    open(makeProject(text.slice(0, 24)), text);
  }
  function suggest(prompt: string) {
    const before =
      value === previous.current.full
        ? previous.current.before
        : value.trimEnd();
    if (before && before !== prompt) prompt = before + "\n" + prompt;
    previous.current = { before, full: prompt };
    change(prompt);
    const textarea = intro.current?.querySelector("textarea");
    textarea?.focus({ preventScroll: true });
    requestAnimationFrame(() =>
      textarea?.setSelectionRange(prompt.length, prompt.length),
    );
  }
  function inspire() {
    const choices = starters.filter((s) => !value.endsWith(s.prompt));
    suggest(choices[Math.floor(Math.random() * choices.length)].prompt);
  }
  function browse(personal: boolean) {
    setMine(personal);
    requestAnimationFrame(() =>
      gallery.current?.scrollIntoView({
        behavior: paused ? "instant" : "smooth",
      }),
    );
  }
  function clone(i: number) {
    const ex = examples[i];
    open(
      makeProject(ex.name, [
        makeVersion(
          ex.prompt,
          ex.html,
          "已从精选示例创建，可以直接使用或继续修改。",
        ),
      ]),
    );
  }
  return (
    <main className={"home" + (paused ? " paused" : "")}>
      <div className="hero">
        <Orbit
          paused={paused}
          toggle={() => {
            try {
              localStorage.setItem("forma-motion", paused ? "on" : "off");
            } catch {
              /* Motion can still be toggled without persistent storage. */
            }
            setPaused(!paused);
          }}
          inspire={inspire}
        />
        <header className="top">
          <Logo />
          <nav className="inline">
            <button className="help explore" onClick={() => browse(false)}>
              <Compass />
              灵感广场
            </button>
            <button
              className="help"
              onClick={() => setHelp(true)}
              aria-label="使用指南"
            >
              <BookOpen />
              <span>使用指南</span>
            </button>
            <button className="my" onClick={() => browse(true)}>
              <Folder />
              我的项目
            </button>
          </nav>
        </header>
        <section className="intro" ref={intro}>
          <h1>
            今天，想<span>创造什么</span>？
          </h1>
          <p>描述你的想法，生成应用，自动验收关键操作</p>
          <Composer
            send={enter}
            value={value}
            change={change}
            paused={paused}
          />
          <div className="starters">
            {starters.slice(batch * 4, batch * 4 + 4).map((s) => (
              <button key={s.title} onClick={() => suggest(s.prompt)}>
                <s.icon />
                {s.title}
              </button>
            ))}
            <button
              aria-label="换一批灵感"
              title="换一批灵感"
              onClick={() => setBatch((batch + 1) % 3)}
            >
              <Shuffle />
            </button>
          </div>
        </section>
        <button
          className="descend"
          onClick={() => browse(mine)}
          aria-label="向下浏览"
        >
          <ArrowDown />
        </button>
      </div>
      <section className="gallery" ref={gallery}>
        <div className="bar">
          <nav>
            <button aria-pressed={!mine} onClick={() => setMine(false)}>
              <Sparkles />
              精选示例
            </button>
            <button aria-pressed={mine} onClick={() => setMine(true)}>
              <Folder />
              我的项目{list.length > 0 && <em>{list.length}</em>}
            </button>
          </nav>
          {!mine && (
            <button className="checkAction" onClick={() => setTour(true)}>
              <FlaskConical />
              <span>体验</span>自动验收
            </button>
          )}
          {mine && list.length > 0 && (
            <label>
              <Search />
              <input
                type="search"
                placeholder="搜索项目"
                aria-label="搜索项目"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          )}
        </div>
        {!mine ? (
          <div className="cards">
            {[3, 1, 4, 0, 5, 2].map((i) => {
              const ex = examples[i];
              const Icon = icons[i];
              return (
                <article className="example" key={i}>
                  <button
                    className="thumb"
                    onClick={() => setDemo(i)}
                    aria-label={"预览" + ex.name}
                  >
                    <iframe
                      loading="lazy"
                      tabIndex={-1}
                      aria-hidden="true"
                      sandbox="allow-scripts"
                      srcDoc={covers[i]}
                      title={ex.name + "缩略图"}
                    />
                    <span className="launch">
                      <Eye /> 互动预览
                    </span>
                  </button>
                  <button
                    className="caption"
                    onClick={() => clone(i)}
                    title="以此示例创建项目"
                  >
                    <Icon />
                    <b>{ex.name}</b>
                    <span>{ex.label}</span>
                    <ArrowUpRight />
                  </button>
                </article>
              );
            })}
          </div>
        ) : filtered.length ? (
          <div className="rows">
            {filtered.map((p) => (
              <div className="projectRow" key={p.id}>
                <button onClick={() => open(p)}>
                  <Layers />
                  <b>{p.name}</b>
                  <span>v{p.versions.length}</span>
                  <small>
                    <Clock3 />
                    {new Date(p.updated).toLocaleString("zh-CN", {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </small>
                </button>
                <button
                  className="ic"
                  onClick={() => setDeleting(p)}
                  aria-label={"删除 " + p.name}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">
            <FolderOpen />
            <p>
              {list.length
                ? "没有匹配的项目"
                : "还没有项目，先描述一个想法或打开示例吧。"}
            </p>
            <button
              className="light"
              onClick={() => {
                window.scrollTo({
                  top: 0,
                  behavior: paused ? "instant" : "smooth",
                });
                intro.current
                  ?.querySelector("textarea")
                  ?.focus({ preventScroll: true });
              }}
            >
              <Plus />
              新建应用
            </button>
          </div>
        )}
      </section>
      {tour && <Playback target={tourTarget} close={closeTour} />}
      {demo !== undefined && (
        <Modal
          title={examples[demo].name}
          close={() => setDemo(undefined)}
          wide
        >
          <iframe
            className="demo"
            title="示例预览"
            sandbox="allow-scripts allow-forms"
            srcDoc={covers[demo]}
          />
          <div className="bar demoFooter">
            <small>试用数据不会保存</small>
            <button className="dark" onClick={() => clone(demo)}>
              <CopyPlus />
              用此示例创建
            </button>
          </div>
        </Modal>
      )}
      {help && (
        <Modal title="使用 Forma" close={() => setHelp(false)}>
          <h3>从一个想法开始</h3>
          <p>
            写下应用的用途、功能和喜欢的风格，按 Enter 生成，Shift + Enter
            换行。点击宇航员获取随机灵感。也可以在精选示例里先试用，再创建自己的副本。
          </p>
          <h3>边预览，边迭代</h3>
          <p>
            在工作台继续描述需求。每次成功修改都会保存为新版本，历史版本可预览和恢复。导出的
            HTML 只包含代码。
          </p>
          <h3>确认应用能用</h3>
          <p>
            新建时，AI
            会为交互应用编写操作步骤。你可以在预览区看到浏览器输入、点击和核对结果。验收卡记录了实际覆盖的操作，点击「回放」即可重新运行。测试记录不会写入你的应用。
          </p>
          <p>
            支持保存的路径会在修改时用旧版写入测试记录，再由新版读回。生成时若验收失败，AI
            会尝试修复一次。仍未通过的修改会单独保留，可查看失败步骤或再次修复。补写步骤和修复会使用模型额度，回放免费。
          </p>
          <h3>数据与隐私</h3>
          <p>
            项目和应用数据仅保存在本浏览器。清除网站数据将删除它们。生成时会发送需求、附件、当前代码和必要的报错信息给模型，请勿输入敏感信息。
          </p>
        </Modal>
      )}
      {deleting && (
        <Modal title="删除项目？" close={() => setDeleting(undefined)}>
          <p>「{deleting.name}」的全部版本和应用数据将被删除，无法撤销。</p>
          <div className="actions">
            <button className="light" onClick={() => setDeleting(undefined)}>
              取消
            </button>
            <button
              className="dark"
              onClick={() => {
                remove(deleting);
                setDeleting(undefined);
              }}
            >
              删除
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
