import { Settings } from 'lucide-react';
import { TelegramSettings } from '@/components/telegram-settings';
import { PageHeader } from '@/components/ui';

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Configurações" icon={<Settings className="h-6 w-6" />} />
      <div className="space-y-6">
        <TelegramSettings />
      </div>
    </>
  );
}
