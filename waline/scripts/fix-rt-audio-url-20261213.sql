UPDATE wl_Comment
SET comment = replace(comment, 'https://dn1.900198.xyz/2026%E5%B9%B411%E6%9C%8819%E6%97%A5%2011%E7%82%B934%E5%88%86%E6%94%BE%E7%96%97%E4%BD%8F%E9%99%A2%E5%AE%89%E6%8E%92.m4a', 'https://dn1.900198.xyz/20261119-radiotherapy-plan.m4a')
WHERE id = 25 AND instr(comment, 'https://dn1.900198.xyz/2026%E5%B9%B411%E6%9C%8819%E6%97%A5%2011%E7%82%B934%E5%88%86%E6%94%BE%E7%96%97%E4%BD%8F%E9%99%A2%E5%AE%89%E6%8E%92.m4a') > 0;
