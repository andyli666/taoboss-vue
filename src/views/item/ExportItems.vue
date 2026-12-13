<template>
  <el-breadcrumb>
    <el-breadcrumb-item :to="{ path: '/' }">首页</el-breadcrumb-item>
    <el-breadcrumb-item>商品管理</el-breadcrumb-item>
    <el-breadcrumb-item>批量导出商品</el-breadcrumb-item>
  </el-breadcrumb>
  <div class="export-page">
    <el-empty description="批量导出商品功能开发中，敬请期待" />
  </div>
</template>

<script setup>
</script>

<style scoped>
.export-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 400px;
  background: #fff;
  border-radius: 8px;
}
</style>
