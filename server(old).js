/**
 * Powerball Winner Alerts — React Native App
 * $2.99/year subscription via Apple In-App Purchase
 * Powerball: pick 6 numbers (1-69)
 * Draws: Wednesday & Saturday at 11 PM ET
 * Design: Red (#cc0000) background, white accents
 */

import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Alert, SafeAreaView, StatusBar, ActivityIndicator,
  Modal, FlatList, Platform, Linking
} from 'react-native';
import * as IAP from 'react-native-iap';

const SERVER_URL = "https://pbalerts-server-production.up.railway.app";
const SUBSCRIPTION_SKU = Platform.OS === 'ios'
  ? 'com.pbwinneralerts.app.yearly'
  : 'com.pbwinneralerts.app.yearly';

const PRIZES = {
  "6": "JACKPOT",
  "5": 1000000,
  "4": 100,
  "3": 7,
};

function checkTicket(ticket, draw) {
  const matched = ticket.numbers.filter(n => draw.numbers.includes(n)).length;
  return { matched, prize: PRIZES[`${matched}`] || 0 };
}

function pickRandom(count, max) {
  const nums = new Set();
  while (nums.size < count) nums.add(Math.floor(Math.random() * max) + 1);
  return [...nums].sort((a, b) => a - b);
}

function NumberPicker({ visible, onClose, onSelect, max, selected, title }) {
  const numbers = Array.from({ length: max }, (_, i) => i + 1);
  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.modalOverlay}>
        <View style={styles.modalBox}>
          <Text style={styles.modalTitle}>{title}</Text>
          <Text style={styles.modalSub}>Pick one number</Text>
          <FlatList data={numbers} numColumns={7} keyExtractor={n => n.toString()} style={styles.numGrid}
            renderItem={({ item }) => (
              <TouchableOpacity style={[styles.numCell, selected === item && styles.numCellSelected]}
                onPress={() => { onSelect(item); onClose(); }}>
                <Text style={[styles.numCellText, selected === item && styles.numCellTextSelected]}>{item}</Text>
              </TouchableOpacity>
            )} />
          <TouchableOpacity style={styles.modalClose} onPress={onClose}>
            <Text style={styles.modalCloseText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function Ball({ num, small = false, onPress, empty = false }) {
  const size = small ? 38 : 46;
  return (
    <TouchableOpacity onPress={onPress} disabled={!onPress}
      style={[styles.ball, empty && styles.ballEmpty,
        { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.ballText, empty && styles.ballTextEmpty, { fontSize: small ? 12 : 15 }]}>
        {empty ? '?' : String(num).padStart(2, '0')}
      </Text>
    </TouchableOpacity>
  );
}

function TicketEditor({ ticket, index, onChange }) {
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerTarget, setPickerTarget] = useState(null);

  return (
    <View style={styles.ticketEditor}>
      <Text style={styles.ticketEditorLabel}>TICKET {String(index + 1).padStart(2, '0')}</Text>
      <Text style={styles.ticketEditorHint}>Tap each ball to enter your number</Text>
      <View style={styles.ballRow}>
        {[0,1,2,3,4,5].map(i => (
          <Ball key={i} num={ticket.numbers[i]} empty={!ticket.numbers[i]} small
            onPress={() => { setPickerTarget(i); setPickerVisible(true); }} />
        ))}
      </View>
      <NumberPicker visible={pickerVisible} onClose={() => setPickerVisible(false)}
        onSelect={num => { const n = [...ticket.numbers]; n[pickerTarget] = num; onChange({ ...ticket, numbers: n }); }}
        max={69} selected={ticket.numbers[pickerTarget]}
        title={`Pick Number ${(pickerTarget||0)+1} (1-69)`} />
    </View>
  );
}

function TicketRow({ ticket, result, index }) {
  const won = result && result.prize > 0;
  const isJackpot = result && result.prize === "JACKPOT";
  return (
    <View style={[styles.ticketRow, won && styles.ticketRowWon]}>
      <View style={styles.ticketHeader}>
        <Text style={styles.ticketLabel}>TICKET {String(index + 1).padStart(2, '0')}</Text>
        {result && <Text style={[styles.ticketPrize, won && styles.ticketPrizeWon]}>
          {isJackpot ? "🎰 JACKPOT!" : won ? `+$${result.prize.toLocaleString()}` : 'No Win'}
        </Text>}
      </View>
      <View style={styles.ballRow}>
        {ticket.numbers.map((n, i) => <Ball key={i} num={n} small />)}
      </View>
      {result && result.matched > 0 && <Text style={styles.matchText}>{result.matched} numbers matched</Text>}
    </View>
  );
}

function SubscriptionScreen({ onSubscribed }) {
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);

  async function handleSubscribe() {
    setLoading(true);
    try {
      await IAP.initConnection();
      const purchase = await IAP.requestSubscription({ sku: SUBSCRIPTION_SKU });
      if (purchase) onSubscribed();
    } catch (err) {
      if (err.code !== 'E_USER_CANCELLED') {
        Alert.alert('Purchase Failed', 'Could not complete purchase. Please try again.');
      }
    }
    setLoading(false);
  }

  async function handleRestore() {
    setRestoring(true);
    try {
      await IAP.initConnection();
      const purchases = await IAP.getAvailablePurchases();
      const valid = purchases.find(p => p.productId === SUBSCRIPTION_SKU);
      if (valid) {
        onSubscribed();
        Alert.alert('Restored!', 'Your subscription has been restored.');
      } else {
        Alert.alert('No Subscription Found', 'No active subscription found.');
      }
    } catch (err) {
      Alert.alert('Restore Failed', 'Could not restore purchases. Please try again.');
    }
    setRestoring(false);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#003087" />
      <View style={styles.subScreen}>
        <View style={styles.subHeader}>
          <View style={styles.goldLine} />
          <Text style={styles.subHeaderState}>POWERBALL</Text>
          <Text style={styles.subHeaderTitle}>Winner Alerts</Text>
          <Text style={styles.subHeaderSub}>Mon · Wed · Sat Draws</Text>
          <View style={styles.goldLine} />
        </View>
        <ScrollView style={styles.subContent}>
          <Text style={styles.subTitle}>Never Miss A Winning Ticket!</Text>
          <Text style={styles.subDesc}>
            Enter your Powerball ticket numbers and we'll text you ONLY when you win!
          </Text>
          <View style={styles.featureList}>
            {[
              'SMS alert ONLY when you win',
              'Mon, Wed & Sat draws covered',
              'Up to 5 tickets per draw',
              'No spam — silent unless you win',
              'Easy setup in under 2 minutes',
              'Available in all Powerball states',
            ].map((f, i) => (
              <Text key={i} style={styles.featureItem}>✅ {f}</Text>
            ))}
          </View>
          <View style={styles.priceBox}>
            <Text style={styles.priceAmount}>$2.99</Text>
            <Text style={styles.pricePer}>per year</Text>
            <Text style={styles.priceSub}>Auto-renews annually. Cancel anytime.</Text>
          </View>
          <TouchableOpacity style={[styles.subBtn, loading && styles.btnDisabled]} onPress={handleSubscribe} disabled={loading}>
            {loading ? <ActivityIndicator color="#003087" /> : <Text style={styles.subBtnText}>SUBSCRIBE — $2.99/YEAR</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.restoreBtn} onPress={handleRestore} disabled={restoring}>
            {restoring ? <ActivityIndicator color="#ffffff" size="small" /> : <Text style={styles.restoreBtnText}>Restore Previous Purchase</Text>}
          </TouchableOpacity>
          <Text style={styles.legalText}>
            Payment will be charged to your Apple ID account. Subscription automatically
            renews unless cancelled at least 24 hours before the end of the current period.
            Manage subscriptions in your App Store account settings.
          </Text>
          <View style={styles.legalLinks}>
            <TouchableOpacity onPress={() => Linking.openURL('https://pbalerts-server-production.up.railway.app/privacy')}>
              <Text style={styles.legalLink}>Privacy Policy</Text>
            </TouchableOpacity>
            <Text style={styles.legalSep}>  |  </Text>
            <TouchableOpacity onPress={() => Linking.openURL('https://www.apple.com/legal/internet-services/itunes/dev/stdeula/')}>
              <Text style={styles.legalLink}>Terms of Use</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  const [subscribed, setSubscribed] = useState(false);
  const [checkingSubscription, setCheckingSubscription] = useState(true);
  const [tab, setTab] = useState('setup');
  const [phone, setPhone] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [registered, setRegistered] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [numTickets, setNumTickets] = useState(1);
  const [tickets, setTickets] = useState([{ numbers: [null,null,null,null,null] }]);
  const [lastDraw, setLastDraw] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [savingTickets, setSavingTickets] = useState(false);

  useEffect(() => {
    checkExistingSubscription();
    return () => { IAP.endConnection(); };
  }, []);

  async function checkExistingSubscription() {
    try {
      await IAP.initConnection();
      const purchases = await IAP.getAvailablePurchases();
      const valid = purchases.find(p => p.productId === SUBSCRIPTION_SKU);
      if (valid) setSubscribed(true);
    } catch (err) { console.log('IAP check error:', err); }
    setCheckingSubscription(false);
  }

  const totalWon = results.reduce((s, r) => (!r || r.prize === "JACKPOT") ? s : s + (r.prize || 0), 0);
  const wonJackpot = results.some(r => r && r.prize === "JACKPOT");

  function handleSetTicketCount(n) {
    setNumTickets(n);
    const c = [...tickets];
    while (c.length < n) c.push({ numbers: [null,null,null,null,null] });
    setTickets(c.slice(0, n));
  }

  function updateTicket(i, u) { const t = [...tickets]; t[i] = u; setTickets(t); }

  function validateTickets() {
    for (let i = 0; i < numTickets; i++) {
      const t = tickets[i];
      if (t.numbers.some(n => !n)) { Alert.alert('Incomplete', `Fill all numbers for Ticket ${i+1}.`); return false; }
      if (new Set(t.numbers).size !== 6) { Alert.alert('Duplicate Numbers', `Ticket ${i+1} has duplicates.`); return false; }
    }
    return true;
  }

  async function registerPhone() {
    const c = phoneInput.replace(/\D/g, '');
    if (c.length !== 10) { Alert.alert('Invalid Number', 'Enter a valid 10-digit US phone number.'); return; }
    if (!validateTickets()) return;
    setRegistering(true);
    try {
      const res = await fetch(`${SERVER_URL}/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: c, tickets: tickets.slice(0, numTickets) }) });
      const data = await res.json();
      if (res.ok) { setPhone(c); setRegistered(true); Alert.alert("Registered!", `We'll text you ONLY when you win!`); }
      else Alert.alert('Error', data.error || 'Could not register.');
    } catch { Alert.alert('Connection Error', 'Could not reach server.'); }
    setRegistering(false);
  }

  async function saveTickets() {
    if (!phone) { Alert.alert('Register First', 'Save your phone number first.'); return; }
    if (!validateTickets()) return;
    setSavingTickets(true);
    try {
      const res = await fetch(`${SERVER_URL}/update-tickets`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, tickets: tickets.slice(0, numTickets) }) });
      const data = await res.json();
      if (res.ok) Alert.alert('Saved!', 'Tickets updated.');
      else Alert.alert('Error', data.error || 'Could not save.');
    } catch { Alert.alert('Connection Error', 'Could not reach server.'); }
    setSavingTickets(false);
  }

  function simulateDraw() {
    if (!validateTickets()) return;
    setLoading(true);
    setTimeout(() => {
      const draw = { numbers: pickRandom(5, 69) };
      setLastDraw(draw);
      setResults(tickets.slice(0, numTickets).map(t => checkTicket(t, draw)));
      setLoading(false); setTab('results');
    }, 1200);
  }

  const nextDraw = (() => {
    const now = new Date(); const day = now.getDay();
    const next = Math.min((3-day+7)%7||7, (6-day+7)%7||7);
    const d = new Date(now); d.setDate(d.getDate() + next);
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  })();

  if (checkingSubscription) {
    return (
      <SafeAreaView style={[styles.safe, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#ffffff" />
      </SafeAreaView>
    );
  }

  if (!subscribed) return <SubscriptionScreen onSubscribed={() => setSubscribed(true)} />;

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#003087" />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 60 }}>
        <View style={styles.header}>
          <View style={styles.goldLine} />
          <Text style={styles.headerState}>POWERBALL</Text>
          <Text style={styles.headerTitle}>Winner Alerts</Text>
          <Text style={styles.headerSub}>Mon · Wed · Sat Draws</Text>
          <View style={styles.goldLine} />
          <View style={styles.nextDrawBadge}>
            <Text style={styles.nextDrawText}>Next draw: {nextDraw}</Text>
          </View>
        </View>
        <View style={styles.tabs}>
          {['setup','results'].map(v => (
            <TouchableOpacity key={v} style={[styles.tab, tab===v && styles.tabActive]} onPress={() => setTab(v)}>
              <Text style={[styles.tabText, tab===v && styles.tabTextActive]}>{v.toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.content}>
          {tab === 'setup' && (
            <View>
              <View style={styles.infoBanner}>
                <Text style={styles.infoBannerTitle}>📱 How It Works</Text>
                <Text style={styles.infoBannerText}>
                  Enter your phone number and Powerball ticket numbers. We check results every Wed & Sat and text you
                  <Text style={styles.infoBannerBold}> only when you win!</Text>
                </Text>
              </View>
              <View style={styles.card}>
                <Text style={styles.cardLabel}>STEP 1 — YOUR PHONE NUMBER</Text>
                <View style={styles.row}>
                  <TextInput style={styles.input} placeholder="(555) 123-4567" placeholderTextColor="#aaaaaa"
                    keyboardType="phone-pad" value={phoneInput} onChangeText={setPhoneInput} maxLength={14} editable={!registered} />
                  <TouchableOpacity style={[styles.saveBtn, registered && styles.saveBtnDone]} onPress={registerPhone} disabled={registering||registered}>
                    {registering ? <ActivityIndicator color="#003087" size="small" /> : <Text style={styles.saveBtnText}>{registered ? '✓ SET' : 'SAVE'}</Text>}
                  </TouchableOpacity>
                </View>
                {registered && <Text style={styles.phoneConfirm}>✓ ({phone.slice(0,3)}) {phone.slice(3,6)}-{phone.slice(6)} registered</Text>}
              </View>
              <View style={styles.card}>
                <Text style={styles.cardLabel}>STEP 2 — YOUR TICKET NUMBERS</Text>
                <Text style={styles.cardHint}>Tap each ball to enter numbers from your Powerball ticket</Text>
                <Text style={styles.cardHint2}>White balls: 1-69</Text>
                <View style={[styles.row, { marginTop: 12, marginBottom: 8 }]}>
                  <Text style={styles.countLabel}>Number of tickets:</Text>
                  {[1,2,3,4,5].map(n => (
                    <TouchableOpacity key={n} style={[styles.countBtn, numTickets===n && styles.countBtnActive]} onPress={() => handleSetTicketCount(n)}>
                      <Text style={[styles.countBtnText, numTickets===n && styles.countBtnTextActive]}>{n}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {tickets.slice(0, numTickets).map((t, i) => <TicketEditor key={i} ticket={t} index={i} onChange={u => updateTicket(i, u)} />)}
                <TouchableOpacity style={[styles.saveTicketsBtn, savingTickets && styles.btnDisabled]} onPress={saveTickets} disabled={savingTickets}>
                  {savingTickets ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.saveTicketsBtnText}>💾  SAVE MY TICKETS</Text>}
                </TouchableOpacity>
              </View>
              <TouchableOpacity style={[styles.mainBtn, loading && styles.btnDisabled]} onPress={simulateDraw} disabled={loading}>
                {loading ? <ActivityIndicator color="#003087" /> : <Text style={styles.mainBtnText}>⚡  PREVIEW A DRAW (TEST)</Text>}
              </TouchableOpacity>
              <Text style={styles.hint}>Live results checked Mon, Wed & Sat at 11 PM ET</Text>
            </View>
          )}
          {tab === 'results' && (
            <View>
              {!lastDraw ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyIcon}>🎯</Text>
                  <Text style={styles.emptyText}>No preview yet{'\n'}Enter tickets and tap "Preview a Draw"</Text>
                  <Text style={styles.emptySubText}>Real results texted only when you win!</Text>
                </View>
              ) : (
                <>
                  <View style={styles.previewBadge}><Text style={styles.previewBadgeText}>⚡ SIMULATED PREVIEW — Not a real draw</Text></View>
                  <View style={[styles.card, styles.winCard]}>
                    <Text style={styles.cardLabel}>WINNING NUMBERS</Text>
                    <View style={[styles.ballRow, { justifyContent: 'center', marginTop: 12 }]}>
                      {lastDraw.numbers.map((n, i) => <Ball key={i} num={n} />)}
                    </View>
                  </View>
                  <View style={[styles.card, (totalWon>0||wonJackpot) && styles.winCard]}>
                    <Text style={styles.cardLabel}>TOTAL WINNINGS</Text>
                    {wonJackpot ? <Text style={styles.jackpotText}>🎰 JACKPOT!</Text>
                      : <Text style={[styles.totalAmount, totalWon>0 && styles.totalAmountWon]}>${totalWon.toLocaleString()}</Text>}
                    {(totalWon>0||wonJackpot) ? <Text style={styles.congrats}>🎉 You would have been texted!</Text>
                      : <Text style={styles.noWinNote}>No text would be sent for this draw.</Text>}
                  </View>
                  <Text style={[styles.cardLabel, { marginBottom: 10 }]}>YOUR TICKETS</Text>
                  {tickets.slice(0, numTickets).map((t, i) => <TicketRow key={i} ticket={t} result={results[i]} index={i} />)}
                </>
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#cc0000' },
  container: { flex: 1, backgroundColor: '#f5f5f5', maxWidth: 600, width: '100%', alignSelf: 'center' },
  subScreen: { flex: 1, backgroundColor: '#cc0000', maxWidth: 600, width: '100%', alignSelf: 'center' },
  subHeader: { alignItems: 'center', padding: 24, paddingBottom: 16, backgroundColor: '#cc0000' },
  goldLine: { width: '100%', height: 4, backgroundColor: '#ffffff', marginVertical: 6, borderRadius: 2 },
  subHeaderState: { fontSize: 16, fontWeight: '900', color: '#ffffff', letterSpacing: 6, marginTop: 8 },
  subHeaderTitle: { fontSize: 52, fontWeight: '900', color: '#ffffff', letterSpacing: -1, marginBottom: 2 },
  subHeaderSub: { fontSize: 13, color: '#ffffff', fontWeight: '700', marginBottom: 6 },
  subContent: { padding: 24, backgroundColor: '#cc0000' },
  subTitle: { fontSize: 22, fontWeight: '900', color: '#ffffff', textAlign: 'center', marginBottom: 12, marginTop: 16 },
  subDesc: { fontSize: 14, color: '#aaccff', textAlign: 'center', lineHeight: 22, marginBottom: 24 },
  featureList: { backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 16, padding: 20, marginBottom: 24, borderWidth: 1, borderColor: '#ffffff' },
  featureItem: { fontSize: 14, color: '#ffffff', marginBottom: 10, lineHeight: 22 },
  priceBox: { alignItems: 'center', marginBottom: 24 },
  priceAmount: { fontSize: 48, fontWeight: '900', color: '#ffffff' },
  pricePer: { fontSize: 16, color: '#aaccff', marginTop: -8 },
  priceSub: { fontSize: 12, color: '#aaaaaa', marginTop: 4 },
  subBtn: { backgroundColor: '#ffffff', borderRadius: 14, padding: 18, alignItems: 'center', marginBottom: 16 },
  subBtnText: { color: '#003087', fontWeight: '900', fontSize: 15, letterSpacing: 1 },
  restoreBtn: { alignItems: 'center', marginBottom: 20 },
  restoreBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
  legalText: { fontSize: 10, color: '#aaaaaa', textAlign: 'center', lineHeight: 16, marginTop: 8 },
  legalLinks: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 8, marginBottom: 40 },
  legalLink: { fontSize: 12, fontWeight: '600', textDecorationLine: 'underline', color: '#ffffff' },
  legalSep: { fontSize: 12, color: '#aaaaaa' },
  header: { alignItems: 'center', padding: 24, paddingBottom: 16, backgroundColor: '#003087' },
  headerState: { fontSize: 16, fontWeight: '900', color: '#ffffff', letterSpacing: 6, marginTop: 4 },
  headerTitle: { fontSize: 52, fontWeight: '900', color: '#ffffff', letterSpacing: -1, marginBottom: 2 },
  headerSub: { fontSize: 13, color: '#ffffff', fontWeight: '700', marginBottom: 6 },
  nextDrawBadge: { backgroundColor: 'rgba(212,175,55,0.2)', borderWidth: 1, borderColor: '#ffffff', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6, marginTop: 8 },
  nextDrawText: { fontSize: 11, color: '#ffffff', fontWeight: '600' },
  tabs: { flexDirection: 'row', justifyContent: 'center', gap: 8, padding: 16, backgroundColor: '#002060', borderBottomWidth: 1, borderBottomColor: '#ffffff' },
  tab: { paddingHorizontal: 24, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#ffffff' },
  tabActive: { backgroundColor: '#ffffff', borderColor: '#ffffff' },
  tabText: { color: '#ffffff', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  tabTextActive: { color: '#003087' },
  content: { padding: 16, backgroundColor: '#f5f5f5' },
  infoBanner: { backgroundColor: '#fff8e1', borderWidth: 1, borderColor: '#ffffff', borderRadius: 14, padding: 16, marginBottom: 14 },
  infoBannerTitle: { color: '#003087', fontWeight: '700', fontSize: 13, marginBottom: 8 },
  infoBannerText: { color: '#333333', fontSize: 13, lineHeight: 20 },
  infoBannerBold: { color: '#003087', fontWeight: '700' },
  card: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#eeeeee', borderRadius: 16, padding: 18, marginBottom: 14 },
  winCard: { borderColor: '#ffffff', backgroundColor: '#fffdf0' },
  cardLabel: { fontSize: 10, letterSpacing: 3, color: '#003087', fontWeight: '700', marginBottom: 6 },
  cardHint: { fontSize: 12, color: '#666666', marginBottom: 2 },
  cardHint2: { fontSize: 11, color: '#999999', marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  input: { flex: 1, backgroundColor: '#f9f9f9', borderWidth: 1, borderColor: '#dddddd', borderRadius: 10, padding: 12, color: '#000000', fontSize: 15 },
  saveBtn: { backgroundColor: '#003087', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 12, minWidth: 60, alignItems: 'center' },
  saveBtnDone: { backgroundColor: '#e8f8ef', borderWidth: 1, borderColor: '#4dcc88' },
  saveBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 12, letterSpacing: 1 },
  phoneConfirm: { color: '#4dcc88', fontSize: 12, marginTop: 10, fontWeight: '600' },
  countLabel: { fontSize: 12, color: '#333', fontWeight: '600' },
  countBtn: { width: 40, height: 40, borderRadius: 8, backgroundColor: '#f5f5f5', borderWidth: 1, borderColor: '#dddddd', alignItems: 'center', justifyContent: 'center' },
  countBtnActive: { backgroundColor: '#003087', borderColor: '#ffffff' },
  countBtnText: { color: '#333333', fontSize: 15, fontWeight: '700' },
  countBtnTextActive: { color: '#ffffff' },
  ticketEditor: { backgroundColor: '#f9f9f9', borderRadius: 12, padding: 14, marginTop: 10, borderWidth: 1, borderColor: '#ffffff' },
  ticketEditorLabel: { fontSize: 10, color: '#003087', fontWeight: '700', letterSpacing: 2, marginBottom: 4 },
  ticketEditorHint: { fontSize: 11, color: '#999999', marginBottom: 10 },
  ballRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  ball: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff', shadowColor: '#ffffff', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 3 },
  ballEmpty: { backgroundColor: '#f0f0f0', borderWidth: 1.5, borderColor: '#ffffff', borderStyle: 'dashed' },
  ballText: { fontWeight: '800', color: '#003087' },
  ballTextEmpty: { color: '#cccccc' },
  saveTicketsBtn: { marginTop: 14, backgroundColor: '#fff8e1', borderWidth: 1, borderColor: '#ffffff', borderRadius: 10, padding: 13, alignItems: 'center' },
  saveTicketsBtnText: { color: '#003087', fontWeight: '700', fontSize: 13, letterSpacing: 1 },
  mainBtn: { backgroundColor: '#ffffff', borderRadius: 14, padding: 16, alignItems: 'center', marginBottom: 10 },
  btnDisabled: { backgroundColor: '#eeeeee' },
  mainBtnText: { color: '#003087', fontWeight: '800', fontSize: 14, letterSpacing: 2 },
  hint: { textAlign: 'center', fontSize: 11, color: '#aaaaaa', lineHeight: 18 },
  previewBadge: { backgroundColor: '#fff8f0', borderWidth: 1, borderColor: '#ffe0b0', borderRadius: 8, padding: 8, alignItems: 'center', marginBottom: 14 },
  previewBadgeText: { color: '#cc6600', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  emptyState: { alignItems: 'center', padding: 50 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyText: { color: '#aaaaaa', textAlign: 'center', fontSize: 13, lineHeight: 22, fontWeight: '600', marginBottom: 12 },
  emptySubText: { color: '#cccccc', textAlign: 'center', fontSize: 12, lineHeight: 18 },
  totalAmount: { fontSize: 48, fontWeight: '900', color: '#cccccc', textAlign: 'center', marginVertical: 8 },
  totalAmountWon: { color: '#ffffff' },
  jackpotText: { fontSize: 36, fontWeight: '900', color: '#ffffff', textAlign: 'center', marginVertical: 8 },
  congrats: { textAlign: 'center', fontSize: 14, color: '#003087', marginTop: 4 },
  noWinNote: { textAlign: 'center', fontSize: 12, color: '#aaaaaa', marginTop: 4 },
  ticketRow: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#eeeeee', borderRadius: 12, padding: 14, marginBottom: 10 },
  ticketRowWon: { backgroundColor: '#fffdf0', borderColor: '#ffffff' },
  ticketHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  ticketLabel: { fontSize: 10, color: '#aaaaaa', fontWeight: '700', letterSpacing: 2 },
  ticketPrize: { fontSize: 12, color: '#aaaaaa', fontWeight: '700' },
  ticketPrizeWon: { color: '#003087', backgroundColor: '#fff8e1', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  matchText: { fontSize: 11, color: '#336633', marginTop: 8 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '80%' },
  modalTitle: { fontSize: 18, fontWeight: '900', textAlign: 'center', marginBottom: 4, color: '#003087' },
  modalSub: { fontSize: 12, color: '#999', textAlign: 'center', marginBottom: 16 },
  numGrid: { maxHeight: 300 },
  numCell: { width: 42, height: 42, margin: 3, borderRadius: 8, backgroundColor: '#f5f5f5', borderWidth: 1, borderColor: '#dddddd', alignItems: 'center', justifyContent: 'center' },
  numCellSelected: { backgroundColor: '#003087', borderColor: '#ffffff' },
  numCellText: { fontSize: 14, fontWeight: '700', color: '#333333' },
  numCellTextSelected: { color: '#ffffff' },
  modalClose: { marginTop: 16, borderWidth: 1, borderRadius: 10, padding: 12, alignItems: 'center', borderColor: '#003087' },
  modalCloseText: { fontWeight: '700', fontSize: 14, color: '#003087' },
});