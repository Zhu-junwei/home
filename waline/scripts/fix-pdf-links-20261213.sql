-- 修 id=25 留言里两条坏掉的 PDF 链接（可重复执行，匹配不到就 0 行）。
--
-- 原文写法是 `(文件名.pdf)[地址]`：Markdown 不认这种顺序，会渲染成
-- 一段文字加一个方括号里的链接；而且两个地址都在复制时被截断了。
-- 这里改成 `[文件名.pdf](完整地址)`，文件名与地址均已验证（HTTP 206 / application/pdf）。
--
-- 注意：用户在后台编辑正文时会把整段文本覆盖回去，这条 SQL 需要重新执行，
-- 或者把下面两行正确写法直接替换进他的原稿。

UPDATE wl_Comment
SET comment = replace(
  comment,
  '(朱俊伟_男_31岁_中枢神经脱髓鞘6项抗体_脑脊液.pdf)[https://dn1.900198.xyz/%E6%9C%B1%E4%BF%8A%E4%BC%9F_%E7%94%B7_31%E5%B2%81_%E4%B8%AD%E6%9E%A2%E7%A5%9E%E7%BB%8F%E8%84%B1%E9%AB%93%E9%9E%986%E9%A1%B9]',
  '[朱俊伟_男_31岁_中枢神经脱髓鞘6项抗体_脑脊液.pdf](https://dn1.900198.xyz/%E6%9C%B1%E4%BF%8A%E4%BC%9F_%E7%94%B7_31%E5%B2%81_%E4%B8%AD%E6%9E%A2%E7%A5%9E%E7%BB%8F%E8%84%B1%E9%AB%93%E9%9E%986%E9%A1%B9%E6%8A%97%E4%BD%93_%E8%84%91%E8%84%8A%E6%B6%B2.pdf)'
)
WHERE id = 25;

UPDATE wl_Comment
SET comment = replace(
  comment,
  '(朱俊伟_男_31岁_寡克隆全套_血清+脑脊液.pdf)[https://dn1.900198.xyz/%E6%9C%B1%E4%BF%8A%E4%BC%9F_%E7%94%B7_31%E5%B2%81_%E5%AF%A1%E5%85%8B%E9%9A%86%E5%85%A8%E5%A5%97_%E8%A1%80%E6%B8%85%2B%E8%84]',
  '[朱俊伟_男_31岁_寡克隆全套_血清+脑脊液.pdf](https://dn1.900198.xyz/%E6%9C%B1%E4%BF%8A%E4%BC%9F_%E7%94%B7_31%E5%B2%81_%E5%AF%A1%E5%85%8B%E9%9A%86%E5%85%A8%E5%A5%97_%E8%A1%80%E6%B8%85%2B%E8%84%91%E8%84%8A%E6%B6%B2.pdf)'
)
WHERE id = 25;
