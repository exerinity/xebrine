import type { radio_station_record } from '../api/radio_browser';
import type { ContextMenuItem } from '../components/context_menu';
import { searchLabel, type SearchEngineId } from './search_engine';
import { search_menu_item } from './search_menu';
import { radio_location } from './radio_station';
import { toast } from './toast';

export function radio_station_menu_items(
  station: radio_station_record,
  options: {
    playing: boolean;
    search_engine: SearchEngineId;
    custom_search_url: string;
    on_open(): void;
    on_play(): void;
  }
): ContextMenuItem[] {
  const location = radio_location(station);
  return [
    { label: 'Open station', heading: 'Station', onSelect: options.on_open },
    { label: options.playing ? 'Stop radio' : 'Play station', onSelect: options.on_play },
    { label: 'Copy station name', heading: 'Copy', onSelect: () => {
      navigator.clipboard.writeText(station.name)
        .then(() => toast.success('Copied the station name', 800))
        .catch(() => toast.error("Couldn't copy the station name"));
    } },
    {
      ...search_menu_item(station.name, options.search_engine, options.custom_search_url),
      heading: 'Search'
    },
    search_menu_item(
      location,
      options.search_engine,
      options.custom_search_url,
      `Search location with ${searchLabel(options.search_engine, options.custom_search_url).replace(/^Search /, '')}`
    )
  ];
}
