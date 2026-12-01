# Поля дашборда (объект DATA для save_dashboard)

Отдавай в `save_dashboard` объект `DATA` целиком. Поля, по которым нет данных, — `[]` или `{}`. Числа — числами. Объект `LINKS` (менторство и эфиры) сервер добавляет сам, его не передавай.

```
ПОЛЯ DATA (агент заполняет только объект DATA ниже):
  setup {done, steps{claude,instagram,metricool,connector,competitors,search,night}}
  author {name, handle, link, niche}; updated; source; summary
  goal {now, target, deadline:'ДД.ММ.ГГГГ', day, week, status:'ok'|'late'|'fast', history{labels,values}, wins[], story, advice[]}
  networks {items[{name, url, followers, week, views, best, note}], summary[]}
  hooks {today[{hook, pain, caption, codeword}], tests[{hook, date, views, saves, shares, verdict:'win'|'lose'|'wait'}]}
  carousels [{title, slides[], caption}]
  channel {name, url, posts[{day, type, text}]}
  magnets {items[{name, codeword, taken, note}], idea{name, inside, codeword}}
  playbook [{rule, proof, date}]
  sales {items[{date, product, sum, source}]}
  night {date, analyzed{us,ru,cis}, headline, worked[], now_us[], soon_ru[], pain_week, today}
  pains {niche, items[{pain, demand, heat:'up'|'flat'|'down', score:1-10, evidence, links[{label,url}], covered:число, idea}]}
  wave {main[], items[{topic, value, us, ru, cis, forecast, fit, links[{label,url}]}]}
  creators {analysis[], accounts[{handle, lang, followers, reels, avg_likes}], top_reels[{creator, lang, url, hook, topic, likes, comments, codeword}], new[{creator, url, lang, followers, why, example, example_url}]}
  reels [{title, goal, pain, format, duration, hook_screen, hook_voice, voiceover, beats[{t,say,frame,text}], cta, codeword, caption, edit, shots[{n,what,camera,frame,sec,note}]}]
  reels_start [] — «С чего начать» над темами; у каждого reels[] ещё: why, steps[], prompt (промт для сценария, копируется)
  pains.intro; у болей ещё what («что снять»)
  shoot {title, intro, prep[], before[], general[]}; shots[] могут быть {n, t:'0–2 с', name, how, say}
  montage {note, templates[{n, name, what, need, badge, soon, example{title, url, views, saves, shares, comments}}], done[{date, title, format, file}]}
  stats {kpis[{label,value,delta,trend,note}], views_by_day{labels,values,current_from}, followers_by_day{labels,came,left}, reels[{when,title,url,views,shares,saves,comments}]}
  money {followers, reach30, views, price, audience:'low'|'mid'|'high', note}
  funnel {steps[{name, value}], advice[], schemes[{name, steps, why}]}
  visual {name, mood, palette[{name,hex}], fonts[], rules[], avoid[]}
  avatar {score, verdict:'keep'|'change', photo, name, bio, ideas[], highlights[]}
  week {summary[], actions[], plan[{day,task}], worked[], failed[], check[{rec,status,result}]}
  --- добавлено 10.11 ---
  date 'ДД.ММ.ГГГГ' — дата отчёта; today {date, main: индекс рилса в reels (обычно 0), time: '19:00', template: 'Шаблон 5 «Показываю в чате»…', steps[]} — вкладка «Сегодня», она первая
  pains.date, wave.date, creators.date — когда блок собран; не сегодня → в дашборде пометка «старое»
  pains.items[] ещё: quotes[] — как говорят люди (цитаты из комментариев), hook — готовый хук на эту боль
  creators.million {intro, bets[{rank:1|2|3, label:'Ставка №1'|'Тема-отгрузка'…, title, why[], codeword}], rivals[{creator, url, followers, reel, reel_url, stats, take}]}
  creators.cases [{creator, url, hook, format, views, reel_url}] — залетевшие рилс в нише
  creators.new[] ещё: country, ru — дошло ли до РФ/СНГ: 'нет' | 'первые' | 'уже есть'
  reels[] ещё: tag:'охват'|'рост'|'профиль'|'пересылка'|'продажа', proof[{label,url}] — почему залетит, с доказательствами
  shoot.scheme {window:'left'|'right', how[], tech[], tips[]}; shoot.place {score, checks[{name, ok, note}], tip}
  covers [{title, script, theme, tag, file}] — обложки к темам недели (file — где лежит готовая картинка)
  plan {intro, days[{date, tag, title, format, hook, codeword, source, source_url, done}]} — контент-план до цели
  chatplace {updated, words[{word, wrote, got, subscribed}]} — цифры ChatPlace по кодовым словам
  visual ещё: frame[] — макет кадра по зонам, techniques[{name, why, how}], refs[{label,url}]
  avatar ещё: checks[{name, ok, note}], prompt — промт для теста новой аватарки
  --- добавлено 12.11 ---
  today.carried {from:'ДД.ММ', times:1|2} — рилс дня перенесён, потому что ещё не снят
  night.us_mode 'chrome' | 'metricool' — откуда разбор США; 'metricool' → на «Сегодня» плашка «напиши „Утро“»
  goal.steps [{target, by:'ДД.ММ.ГГГГ', done:true|false}] — ступеньки к цели (ближняя первой невыполненной)
  week.vision[] — главный разбор недели: причина, что убрать, что усилить; week.rules[] — 3 правила на эту неделю; week.codeword — одно слово на месяц
```
