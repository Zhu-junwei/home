<template>
  <div :class="store.mobileOpenState ? 'left hidden' : 'left'">
    <Message />
    <SocialLinks />
    <!-- 留言板入口 -->
    <div
      class="guestbook-entry cards"
      role="button"
      tabindex="0"
      aria-label="打开留言板"
      @click="openGuestbook"
      @keydown.enter.prevent="openGuestbook"
      @keydown.space.prevent="openGuestbook"
    >
      <Icon size="15" class="entry-icon">
        <CommentDots />
      </Icon>
      <span class="entry-title">留言板</span>
      <span class="entry-desc">路过就留一句，不用登录</span>
      <Icon size="11" class="entry-arrow">
        <ChevronRight />
      </Icon>
    </div>
  </div>
</template>

<script setup>
import { mainStore } from "@/store";
import Message from "@/components/Message.vue";
import SocialLinks from "@/components/SocialLinks.vue";
import { Icon } from "@vicons/utils";
import CommentDots from "@vicons/fa/CommentDots";
import ChevronRight from "@vicons/fa/ChevronRight";
const store = mainStore();

// 打开留言板弹层
const openGuestbook = () => {
  store.guestbookOpen = true;
};
</script>

<style lang="scss" scoped>
.left {
  // flex: 1 0 0%;
  width: 50%;
  margin-right: 10px;
  transform: translateY(20px);
  &.hidden {
    display: none;
  }
  @media (max-width: 720px) {
    margin-right: 0;
    width: 100%;
  }
}

.guestbook-entry {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: 460px;
  height: 44px;
  margin-top: 0.5rem;
  padding: 0 14px;
  color: rgb(255 255 255 / 80%);
  font-size: 0.88rem;
  animation: fade 0.5s;

  .entry-icon {
    opacity: 0.75;
    flex-shrink: 0;
  }

  .entry-title {
    letter-spacing: 0.5px;
    flex-shrink: 0;
  }

  .entry-desc {
    margin-right: auto;
    font-size: 0.76rem;
    color: rgb(255 255 255 / 40%);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .entry-arrow {
    flex-shrink: 0;
    opacity: 0.35;
    transition:
      transform 0.25s,
      opacity 0.25s;
  }

  &:hover {
    color: #fff;

    .entry-arrow {
      opacity: 0.8;
      transform: translateX(2px);
    }
  }

  &:focus-visible {
    outline: 1px solid rgb(255 255 255 / 45%);
    outline-offset: 1px;
  }

  @media (max-width: 840px) {
    width: fit-content;
    min-width: 132px;
    margin: 0.9rem auto 0;
    padding: 0 18px;
    justify-content: center;
    gap: 6px;
    border-radius: 999px;

    .entry-desc,
    .entry-arrow {
      display: none;
    }
  }

  @media (max-width: 720px) {
    height: 40px;
    margin-top: 0.8rem;
    font-size: 0.84rem;
  }
}
</style>
