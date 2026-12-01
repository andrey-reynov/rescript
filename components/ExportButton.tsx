"use client";
import {Download} from 'lucide-react';
import {useEditorStore} from '@/lib/store';
import {useI18n} from './I18nProvider';
import Button from './Button';
export default function ExportButton(){
  const {t}=useI18n(),status=useEditorStore(s=>s.status);
  return <Button variant="accent" disabled={status!=='ready'&&status!=='exporting'} onClick={()=>useEditorStore.getState().setExportOpen(true)}><Download size={15}/>{t('editor.export')}</Button>;
}
