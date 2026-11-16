<template>
  <div class="setting">
    <ElCollapse class="collapse" v-model="activeName" accordion>
      <ElCollapseItem title="个性壁纸" name="1">
        <div class="bg-set">
          <ElRadioGroup v-model="coverType" text-color="#ffffff">
            <ElRadio value="0" size="large" border>默认壁纸</ElRadio>
            <ElRadio value="1" size="large" border>每日一图</ElRadio>
            <ElRadio value="2" size="large" border>随机风景</ElRadio>
            <ElRadio value="3" size="large" border>随机动漫</ElRadio>
          </ElRadioGroup>
        </div>
      </ElCollapseItem>
      <ElCollapseItem title="个性化调整" name="2">
        <div class="item">
          <span class="text">建站日期显示</span>
          <ElSwitch
            v-model="siteStartShow"
            inline-prompt
            :active-icon="CheckSmall"
            :inactive-icon="CloseSmall"
          />
        </div>
      </ElCollapseItem>
      <ElCollapseItem title="音乐设置" name="3">
        <div class="item">
          <span class="text">音乐组件</span>
          <ElSwitch
            v-model="musicEnabled"
            inline-prompt
            :active-icon="CheckSmall"
            :inactive-icon="CloseSmall"
          />
        </div>
        <div class="item">
          <span class="text">自动播放</span>
          <ElSwitch
            v-model="musicAutoPlay"
            inline-prompt
            :active-icon="CheckSmall"
            :inactive-icon="CloseSmall"
          />
        </div>
        <div class="item slider-item">
          <span class="text">封面模糊度</span>
          <ElSlider v-model="musicCoverBlur" :min="0" :max="20" :step="1" />
        </div>
        <div class="item slider-item">
          <span class="text">封面亮度</span>
          <ElSlider v-model="musicCoverBrightness" :min="0.3" :max="1.5" :step="0.05" />
        </div>
      </ElCollapseItem>
      <ElCollapseItem title="宠物设置" name="4">
        <div class="item">
          <span class="text">宠物开关</span>
          <ElSwitch
            v-model="onekoEnabled"
            inline-prompt
            :active-icon="CheckSmall"
            :inactive-icon="CloseSmall"
          />
        </div>
        <div class="item">
          <span class="text">点击爱心动效</span>
          <ElSwitch
            v-model="onekoHeartsEnabled"
            inline-prompt
            :active-icon="CheckSmall"
            :inactive-icon="CloseSmall"
          />
        </div>
        <div class="item">
          <span class="text">弹字动画</span>
          <ElSwitch
            v-model="onekoBubbleEnabled"
            inline-prompt
            :active-icon="CheckSmall"
            :inactive-icon="CloseSmall"
          />
        </div>
        <div class="item">
          <span class="text">宠物形象</span>
          <ElRadioGroup v-model="onekoType" text-color="#ffffff">
            <ElRadio value="sakura" size="large" border>樱花猫</ElRadio>
            <ElRadio value="oneko" size="large" border>灰猫</ElRadio>
            <ElRadio value="tora" size="large" border>虎斑猫</ElRadio>
            <ElRadio value="dog" size="large" border>小狗</ElRadio>
            <ElRadio value="tomoyo" size="large" border>Tomoyo</ElRadio>
            <ElRadio value="bsd" size="large" border>BSD</ElRadio>
          </ElRadioGroup>
        </div>
      </ElCollapseItem>
    </ElCollapse>
  </div>
</template>

<script setup>
import CheckSmall from "@icon-park/vue-next/es/icons/CheckSmall";
import CloseSmall from "@icon-park/vue-next/es/icons/CloseSmall";
import { ElCollapse, ElCollapseItem } from "element-plus/es/components/collapse/index";
import { ElRadio, ElRadioGroup } from "element-plus/es/components/radio/index";
import { ElSwitch } from "element-plus/es/components/switch/index";
import { ElSlider } from "element-plus/es/components/slider/index";
import "element-plus/es/components/collapse/style/css";
import "element-plus/es/components/collapse-item/style/css";
import "element-plus/es/components/radio-group/style/css";
import "element-plus/es/components/radio/style/css";
import "element-plus/es/components/switch/style/css";
import "element-plus/es/components/slider/style/css";
import { mainStore } from "@/store";
import { storeToRefs } from "pinia";

const store = mainStore();
const {
  coverType,
  siteStartShow,
  musicEnabled,
  musicAutoPlay,
  musicCoverBlur,
  musicCoverBrightness,
  onekoType,
  onekoEnabled,
  onekoHeartsEnabled,
  onekoBubbleEnabled,
} = storeToRefs(store);
const activeName = ref("1");
</script>

<style lang="scss" scoped>
.setting {
  .collapse {
    border-radius: 8px;
    --el-collapse-content-bg-color: #ffffff10;
    border-color: transparent;
    overflow: hidden;

    :deep(.el-collapse-item__header) {
      background-color: #ffffff30;
      color: #fff;
      font-size: 15px;
      padding-left: 18px;
      border-color: transparent;
    }

    :deep(.el-collapse-item__wrap) {
      border-color: transparent;
      transition-duration: 0.1s;
      transition-timing-function: ease-in-out;

      .el-collapse-item__content {
        padding: 20px;
        .item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          font-size: 14px;
          .el-switch__core {
            border-color: transparent;
            background-color: #ffffff30;
          }
          .el-radio-group {
            .el-radio {
              margin: 2px 10px 2px 0;
              border-radius: 5px;

              &:last-child {
                margin-right: 0;
              }
            }
          }
        }
        // 滑块项：文字与滑块上下排列，滑块占满整行
        .item.slider-item {
          flex-direction: column;
          align-items: stretch;
          margin: 12px 0;
          .text {
            margin-bottom: 6px;
          }
          .el-slider {
            width: 100%;
          }
        }
        .el-radio-group {
          justify-content: space-between;

          .el-radio {
            margin: 10px 16px;
            background: #ffffff26;
            border: 2px solid transparent;
            border-radius: 8px;

            .el-radio__label {
              color: #fff;
            }

            .el-radio__inner {
              background: #ffffff06 !important;
              border: 2px solid #eeeeee !important;
            }

            &.is-checked {
              background: #ffffff06 !important;
              border: 2px solid #eeeeee !important;
            }

            .is-checked {
              .el-radio__inner {
                background-color: #ffffff30 !important;
                border-color: #fff !important;
              }

              & + .el-radio__label {
                color: #fff !important;
              }
            }
          }
        }
      }
    }
  }

  @media (max-width: 720px) {
    .collapse {
      :deep(.el-collapse-item__header) {
        font-size: 14px;
        padding-left: 12px;
      }

      :deep(.el-collapse-item__wrap .el-collapse-item__content) {
        padding: 12px;
      }

      :deep(.el-radio-group) {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      :deep(.el-radio-group .el-radio) {
        width: 100%;
        margin: 0 !important;
      }

      :deep(.item) {
        gap: 10px;
      }
    }
  }
}
</style>
