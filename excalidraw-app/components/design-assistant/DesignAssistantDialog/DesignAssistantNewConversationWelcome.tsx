import React, { useCallback } from "react";

import {
  NEW_CONVERSATION_WELCOME_CARDS,
  type NewConversationWelcomeCard,
} from "../lib/newConversationStylePresets";

import "./DesignAssistantNewConversationWelcome.scss";

export const DesignAssistantNewConversationWelcome: React.FC<{
  onSelectCard: (card: NewConversationWelcomeCard) => void;
}> = ({ onSelectCard }) => {
  const handleSelect = useCallback(
    (card: NewConversationWelcomeCard) => {
      onSelectCard(card);
    },
    [onSelectCard],
  );

  return (
    <section className="design-assistant-welcome" aria-label="新对话欢迎">
      <header className="design-assistant-welcome__hero">
        <h2 className="design-assistant-welcome__title">
          Hi, 我是你的AI设计师
        </h2>
        <p className="design-assistant-welcome__subtitle">
          让我们开始今天的创作吧!
        </p>
      </header>

      <ul className="design-assistant-welcome__cards">
        {NEW_CONVERSATION_WELCOME_CARDS.map((card) => (
          <li key={card.id}>
            <button
              type="button"
              className="design-assistant-welcome__card"
              onClick={() => handleSelect(card)}
            >
              <img
                className="design-assistant-welcome__card-img"
                src={card.imageSrc}
                alt=""
                draggable={false}
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
