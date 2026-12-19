import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Helmet } from "react-helmet-async";
import { ArrowUpRight, Moon, Sun, Sparkles } from "lucide-react";
import { StickerArt } from "@/components/stickers";
import {
  WelcomeBanknotes,
  WelcomeChart,
  WelcomeCoins,
  WelcomePig,
  WelcomeChecklist,
  WelcomeSavings,
  WelcomeTrend,
} from "./welcome-money-art";
import "./welcome.css";

export default function WelcomePage() {
  const [effects, setEffects] = useState(true);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      return localStorage.getItem("planner-welcome-theme") === "light"
        ? "light"
        : "dark";
    } catch {
      return "dark";
    }
  });
  function changeTheme(next: "light" | "dark") {
    setTheme(next);
    try {
      localStorage.setItem("planner-welcome-theme", next);
    } catch {
      /* Still usable without storage. */
    }
  }
  function toggleEffects() {
    setEffects(!effects);
  }
  return (
    <main
      className={`welcome-page welcome-theme-${theme} ${effects ? "welcome-motion-enabled" : "welcome-still"}`}
    >
      <Helmet>
        <title>Your workspace · Life Planner</title>
        <meta name="robots" content="noindex,nofollow" />
      </Helmet>
      <div className="welcome-background" aria-hidden="true">
        <span className="welcome-orb welcome-orb-mint" />
        <span className="welcome-orb welcome-orb-lilac" />
        <span className="welcome-orb welcome-orb-sun" />
        <div className="welcome-grid" />
        <svg
          className="welcome-trail"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
        >
          <path d="M-90 680C150 810 95 410 310 570S700 910 1090 690 1390 400 1530 510" />
          <circle cx="310" cy="570" r="5" />
          <circle cx="1090" cy="690" r="5" />
        </svg>
        <svg
          className="welcome-hills"
          viewBox="0 0 1440 170"
          preserveAspectRatio="none"
        >
          <path
            className="welcome-hill-back"
            d="M0 75C180 30 210 160 390 94S620 115 800 147 1100 49 1260 87 1390 142 1440 126V170H0Z"
          />
          <path
            className="welcome-hill-front"
            d="M0 119C190 72 250 127 420 157S810 183 1010 134 1250 111 1440 153V170H0Z"
          />
        </svg>
      </div>
      <div className="welcome-decorations" aria-hidden="true">
        <span className="welcome-object welcome-object-cloud">
          <StickerArt name="cloud" size={100} tilt={-7} />
        </span>
        <span className="welcome-object welcome-object-notebook">
          <StickerArt name="notebook" size={76} tilt={10} />
        </span>
        <span className="welcome-object welcome-object-plant">
          <StickerArt name="plant" size={88} tilt={-6} />
        </span>
        <span className="welcome-object welcome-object-pencil">
          <StickerArt name="pencil" size={70} tilt={-16} />
        </span>
        <span className="welcome-object welcome-object-star">
          <StickerArt name="star" size={28} tilt={12} />
        </span>
        <span className="welcome-object welcome-object-banknotes">
          <WelcomeBanknotes size={92} />
        </span>
        <span className="welcome-object welcome-object-coins">
          <WelcomeCoins size={62} />
        </span>
        {Array.from({ length: 10 }, (_, i) => (
          <span
            className="welcome-spark"
            key={i}
            style={{
              left: `${(i * 37 + 7) % 100}%`,
              top: `${(i * 23 + 10) % 92}%`,
              animationDelay: `${i * -0.8}s`,
            }}
          >
            +
          </span>
        ))}
      </div>

      <header className="welcome-header">
        <Link
          to="/"
          className="welcome-brand"
          aria-label="Life Planner home"
        >
          <StickerArt name="bunny" size={36} tilt={-4} />
          <span>
            Life Planner<small>Planner · Finance · Investments</small>
          </span>
        </Link>
        <div className="welcome-controls">
          <div
            className="welcome-themes"
            role="group"
            aria-label="Home screen theme"
          >
            <button
              type="button"
              aria-pressed={theme === "light"}
              onClick={() => changeTheme("light")}
            >
              <Sun size={14} /> Light
            </button>
            <button
              type="button"
              aria-pressed={theme === "dark"}
              onClick={() => changeTheme("dark")}
            >
              <Moon size={14} /> Dark
            </button>
          </div>
          <button
            className="welcome-effects"
            type="button"
            aria-pressed={effects}
            onClick={toggleEffects}
            title="Toggle animations"
          >
            <Sparkles size={15} />
            <span>Motion {effects ? "on" : "off"}</span>
          </button>
        </div>
      </header>

      <section className="welcome-content" aria-labelledby="welcome-title">
        <div className="welcome-hero-art" aria-hidden="true">
          <span className="welcome-hero-bunny">
            <StickerArt name="bunny" size={105} tilt={-6} />
          </span>
          <span className="welcome-hero-book">
            <StickerArt name="book" size={87} tilt={-10} />
          </span>
          <span className="welcome-hero-plant">
            <StickerArt name="plant" size={70} tilt={8} />
          </span>
          <span className="welcome-hero-star">
            <StickerArt name="star" size={27} tilt={15} />
          </span>
        </div>
        <div className="welcome-eyebrow">
          <span /> YOUR WORKSPACE
        </div>
        <h1 id="welcome-title">
          What’s on
          <br />
          <em>your mind today?</em>
        </h1>
        <p className="welcome-intro">
          Plan your week, manage your money or follow the stock market.
        </p>
        <div className="welcome-choices" aria-label="Choose a workspace">
          <Link className="welcome-choice welcome-calendar" to="/app/dashboard">
            <div className="welcome-choice-top">
              <span className="welcome-choice-icon">
                <StickerArt name="notebook" size={42} tilt={-7} />
              </span>
              <span className="welcome-choice-kicker">
                PLANNING & FOCUS
              </span>
              <ArrowUpRight className="welcome-choice-arrow" size={23} />
            </div>
            <div className="welcome-choice-title">
              Planner <span>01</span>
            </div>
            <p>Schedule tasks and track your progress.</p>
            <span className="welcome-choice-cta">
              Open Planner <span>→</span>
            </span>
            <span className="welcome-card-doodle" aria-hidden="true">
              <WelcomeChecklist />
            </span>
          </Link>
          <a className="welcome-choice welcome-finance" href="/finance/">
            <div className="welcome-choice-top">
              <span className="welcome-choice-icon">
                <WelcomePig size={43} />
              </span>
              <span className="welcome-choice-kicker">PERSONAL FINANCE</span>
              <ArrowUpRight className="welcome-choice-arrow" size={23} />
            </div>
            <div className="welcome-choice-title">
              Finance <span>02</span>
            </div>
            <p>Record income and expenses and track your budgets.</p>
            <span className="welcome-choice-cta">
              Open Finance <span>→</span>
            </span>
            <span className="welcome-card-doodle" aria-hidden="true">
              <WelcomeSavings />
            </span>
          </a>
          <a className="welcome-choice welcome-investment" href="/investment/">
            <div className="welcome-choice-top">
              <span className="welcome-choice-icon">
                <WelcomeChart size={43} />
              </span>
              <span className="welcome-choice-kicker">
                STOCKS & MONEY FLOW
              </span>
              <ArrowUpRight className="welcome-choice-arrow" size={23} />
            </div>
            <div className="welcome-choice-title">
              Investments <span>03</span>
            </div>
            <p>Analyse stocks, track money flow, set alerts and practise trading.</p>
            <span className="welcome-choice-cta">
              Open Investments <span>→</span>
            </span>
            <span className="welcome-card-doodle" aria-hidden="true">
              <WelcomeTrend />
            </span>
          </a>
        </div>
      </section>

      <footer className="welcome-footer">
        <div className="welcome-signature">
          <span className="welcome-signature-art">
            <StickerArt name="bunny" size={25} tilt={4} />
          </span>
          <span>
            Life Planner<small>Planner · Finance · Investments</small>
          </span>
        </div>
      </footer>
    </main>
  );
}
