-- The first circles, all closed. A moderator opens them.
insert into public.circles (topic, language)
select t, l from unnest(array['less_scrolling', 'feeling_alone', 'building_myself']) t cross join unnest(array['en', 'hi']) l
where not exists (select 1 from public.circles);
