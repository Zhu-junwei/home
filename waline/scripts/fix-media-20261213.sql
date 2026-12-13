-- 一次性数据修复：把 id=25 留言里失效的音视频写法改成可播放的直链。
--
-- 背景：
-- 1. 留言正文里的 <video> / <audio> 标签不会被渲染（服务端 markdown 固定 html:false），
--    只会显示成一行转义后的文字；
-- 2. 音频直链少了扩展名（真实文件是 .m4a），即使能播也会 404。
--
-- 改法：标签整段换成一条纯 URL。前端会把指向 mp4/m4a 的链接就地换成原生播放器。
-- 顺带修两条写反了的 Markdown 链接（(文件名)[url] -> [文件名](url)）并补全被截断的地址。
-- 执行前原始行已备份到 backups/comment-25-before-media-fix.json。

UPDATE wl_Comment
SET comment = replace(
  comment,
  '<video controls preload="metadata" width="100%" src="https://dn1.900198.xyz/20260907%E8%BE%93%E6%B6%B2%E4%B8%AD%E5%BF%83.mp4"></video>',
  'https://dn1.900198.xyz/20260907%E8%BE%93%E6%B6%B2%E4%B8%AD%E5%BF%83.mp4'
)
WHERE id = 25;

UPDATE wl_Comment
SET comment = replace(
  comment,
  '<audio controls preload="metadata" src="https://dn1.900198.xyz/2026%E5%B9%B409%E6%9C%8821%E6%97%A5%2021%E7%82%B956%E5%88%86%E6%96%B0%E8%B5%B7%E7%82%B9%E5%BA%B7%E5%A4%8D%E5%8C%BB%E9%99%A2"></audio>',
  'https://dn1.900198.xyz/2026%E5%B9%B409%E6%9C%8821%E6%97%A5%2021%E7%82%B956%E5%88%86%E6%96%B0%E8%B5%B7%E7%82%B9%E5%BA%B7%E5%A4%8D%E5%8C%BB%E9%99%A2.m4a'
)
WHERE id = 25;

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
