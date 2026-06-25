import React from "react";
import { Link } from "react-router-dom";

import { HomeEntryCreditsBadge } from "./HomeEntryCreditsBadge";
import { HomeLoginPromoCard } from "./HomeLoginPromoCard";

/** 固定于视口顶部的品牌顶栏（左品牌、右积分徽章 / 登录推广） */
export const HomeEntryHeader: React.FC = () => {
  return (
    <header className="home-entry-header">
      <Link
        to="/home"
        className="home-entry-header__brand"
        aria-label="清绘首页"
      >
        <img
          className="home-entry-header__logo"
          src={`${import.meta.env.BASE_URL}qinghui.png`}
          width={32}
          height={32}
          alt=""
          aria-hidden
        />
        <span className="home-entry-header__name">清绘</span>
      </Link>
      <div className="home-entry-header__end">
        <HomeEntryCreditsBadge />
        <HomeLoginPromoCard />
      </div>
    </header>
  );
};
