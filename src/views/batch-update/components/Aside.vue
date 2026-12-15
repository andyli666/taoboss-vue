﻿﻿﻿﻿﻿﻿﻿<template>
  <el-menu :default-active="activeIndex" class="el-menu-aside" :default-openeds="['1']" router>
    <el-sub-menu index="1">
      <template #title>批量修改</template>
      <!-- <el-menu-item index="/batch-update/title">修改标题</el-menu-item> -->
      <el-menu-item index="/batch-update/title-v2">修改标题</el-menu-item>
      <el-menu-item index="/batch-update/shop-title">修改导购标题</el-menu-item>
      <el-menu-item index="/batch-update/price">修改价格</el-menu-item>
      <el-menu-item index="/batch-update/stock">修改库存</el-menu-item>
      <el-menu-item index="/batch-update/sku-prop-name">修改SKU名称</el-menu-item>
      <el-menu-item index="/batch-update/sku-image">修改SKU图片</el-menu-item>
      <!-- <el-menu-item index="/batch-update/sku-add">增加SKU</el-menu-item> -->
      <el-menu-item index="/batch-update/barcode">修改条形码</el-menu-item>
      <el-menu-item index="/batch-update/cat-prop">修改类目属性</el-menu-item>
      <el-menu-item index="/batch-update/food-prop">修改食品属性</el-menu-item>
      <el-menu-item index="/batch-update/other">修改其他</el-menu-item>
    </el-sub-menu>
  </el-menu>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const activeIndex = computed(() => {
  return route.path
})
</script>

<style scoped>
.el-menu-aside {
  width: 100%
}
</style>