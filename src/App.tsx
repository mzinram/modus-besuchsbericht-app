import { useState } from 'react';
import { Badge, Caption1, MessageBar, MessageBarBody, MessageBarTitle, Tab, TabList } from '@fluentui/react-components';
import {
  CalendarTodayRegular, CalendarTodayFilled, MapRegular, MapFilled, DocumentBulletListRegular, DocumentBulletListFilled,
  BotSparkleRegular, BotSparkleFilled, WifiOffRegular, bundleIcon,
} from '@fluentui/react-icons';
import { useApp } from './AppState';
import { TodayPage } from './pages/TodayPage';
import { MapPage } from './pages/MapPage';
import { ReportsPage } from './pages/ReportsPage';
import { ReportEditor } from './pages/ReportEditor';
import { CopilotPanel } from './components/CopilotPanel';

const TodayIcon = bundleIcon(CalendarTodayFilled, CalendarTodayRegular);
const MapIcon = bundleIcon(MapFilled, MapRegular);
const ReportsIcon = bundleIcon(DocumentBulletListFilled, DocumentBulletListRegular);
const CopilotIcon = bundleIcon(BotSparkleFilled, BotSparkleRegular);

type TabKey = 'heute' | 'karte' | 'berichte' | 'copilot';

export default function App() {
  const { online, provider, reports, loadErrors } = useApp();
  const [tab, setTab] = useState<TabKey>('heute');
  const [editing, setEditing] = useState<string>();
  const pending = reports.filter((r) => r.status === 'bereit' || r.status === 'fehler').length;

  return (
    <div className="app">
      {(!online || provider.mode === 'demo') && (
        <div className={`status-strip ${!online ? 'offline' : ''}`}>
          {!online ? <><WifiOffRegular /> Offline – Berichte werden lokal gespeichert und später übertragen</> : <Caption1>Demo-Modus · Beispieldaten</Caption1>}
        </div>
      )}

      {loadErrors.length > 0 && (
        <MessageBar intent="error" layout="multiline" className="load-errors">
          <MessageBarBody>
            <MessageBarTitle>Daten aus Dataverse konnten nicht geladen werden</MessageBarTitle>
            {loadErrors.map((e) => <div key={e}>{e}</div>)}
          </MessageBarBody>
        </MessageBar>
      )}

      <main className="content">
        {editing ? (
          <ReportEditor key={editing} reportId={editing} onBack={() => setEditing(undefined)} />
        ) : tab === 'heute' ? (
          <TodayPage onOpenReport={setEditing} />
        ) : tab === 'karte' ? (
          <MapPage onOpenReport={setEditing} />
        ) : (
          <ReportsPage onOpenReport={setEditing} />
        )}
      </main>

      {!editing && (
        <nav className="bottom-nav">
          <TabList
            selectedValue={tab}
            onTabSelect={(_, d) => setTab(d.value as TabKey)}
            appearance="subtle"
            size="large"
          >
            <Tab value="heute" icon={<TodayIcon />}>Heute</Tab>
            <Tab value="karte" icon={<MapIcon />}>Karte</Tab>
            <Tab value="berichte" icon={<ReportsIcon />}>
              Berichte{pending > 0 && <Badge size="small" color="warning" className="tab-badge">{pending}</Badge>}
            </Tab>
            <Tab value="copilot" icon={<CopilotIcon />}>Copilot</Tab>
          </TabList>
        </nav>
      )}

      <CopilotPanel open={tab === 'copilot' && !editing} onClose={() => setTab('heute')} />
    </div>
  );
}
