<!--
	全部の画面で共通の <head>
	アイコン、検索結果に出る説明文、リンクを共有したときの表示（OGP）を指定する。
	タブのタイトルは +page.svelte で指定している。
-->
<script>
  let { children } = $props();

  /** 公開しているアドレス */
  const URL = "https://rhythm-card.vercel.app/";
  const TITLE = "リズムカード｜聴いて叩くリズム練習";
  const DESCRIPTION = "リズムカードを見て、聴いて、叩いて練習できる無料のWebアプリ。まねっこ・聴き当て・自動生成で、リズム感と読譜の力を伸ばせます。";
</script>

<svelte:head>
  <!-- Google Search Console の所有者確認（消すと確認が外れる） -->
  <meta name="google-site-verification" content="QvJLZFa2vKxdL1xZaXeegqlpfeifot30Qql3zlCayJc" />

  <!-- アイコン（タブ用と、ホーム画面に追加したとき用） -->
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <meta name="theme-color" content="#1f5fbf" />

  <!-- 検索結果に出る説明文と、正式なアドレス -->
  <meta name="description" content={DESCRIPTION} />
  <link rel="canonical" href={URL} />

  <!-- LINEなどでリンクを送ったときの表示 -->
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="リズムカード" />
  <meta property="og:title" content={TITLE} />
  <meta property="og:description" content={DESCRIPTION} />
  <meta property="og:url" content={URL} />
  <meta property="og:image" content="{URL}ogp.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="ja_JP" />
  <meta name="twitter:card" content="summary_large_image" />
</svelte:head>

{@render children()}
