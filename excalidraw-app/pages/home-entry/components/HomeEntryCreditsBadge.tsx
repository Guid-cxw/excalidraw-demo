import React from "react";

import { AppCreditsBadge } from "../../../components/AppCreditsBadge";

import { useAppUserLoggedIn } from "../hooks/useAppUserLoggedIn";

export const HomeEntryCreditsBadge: React.FC = () => {
  const isLoggedIn = useAppUserLoggedIn();

  if (!isLoggedIn) {
    return null;
  }

  return (
    <AppCreditsBadge
      className="home-entry-header__credits-badge"
      popoverPlacement="below"
    />
  );
};
