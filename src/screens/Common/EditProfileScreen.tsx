import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Text, Pressable, Image } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useTranslationWithUpdate } from '../../hooks/useTranslationWithUpdate';
import { useSelector, useDispatch } from 'react-redux';
import { hp, wp } from '../../utils/size';
import { useTheme } from '../../theme';
import HomeWrapper from '../../wrapper/HomeWrapper';
import { ScreenHeader, Loader } from '../../components';
import SettingsContainer from '../../components/shared/SettingsContainer';
import SettingsItem from '../../components/shared/SettingsItem';
import { routes } from '../../navigation/routes';
import { RootState } from '../../store';
import { chevronIcon } from '../../assets/icons';
import { fontFamilies } from '../../utils/fontFamilies';
import { setUser, updateUser } from '../../store/slices/userSlice';
import apiInstance from '../../api/apiInstance';

const EditProfileScreen = () => {
    const { theme } = useTheme();
    const navigation = useNavigation();
    const { t, i18n } = useTranslationWithUpdate();
  const [langKey, setLangKey] = React.useState(i18n.language);
  React.useEffect(() => {
    const handler = () => setLangKey(i18n.language);
    i18n.on('languageChanged', handler);
    return () => i18n.off('languageChanged', handler);
  }, [i18n]);
    const dispatch = useDispatch();
    const rawUser = useSelector((state: RootState) => state.user.user);
    // Sanitize persisted Redux state — old builds may have stored non-string
    // values (objects, arrays, booleans) that crash React Native when rendered.
    const user = React.useMemo(() => ({
        ...rawUser,
        gender: typeof rawUser?.gender === 'string' ? rawUser.gender : '',
        ageGroup: typeof rawUser?.ageGroup === 'string' ? rawUser.ageGroup : '',
        culturalBackground: typeof rawUser?.culturalBackground === 'string' ? rawUser.culturalBackground : '',
        ethnicity: typeof rawUser?.ethnicity === 'string' ? rawUser.ethnicity : '',
        lgbtqIdentity: typeof rawUser?.lgbtqIdentity === 'string' ? rawUser.lgbtqIdentity : '',
        faithOrBelief: typeof rawUser?.faithOrBelief === 'string' ? rawUser.faithOrBelief : '',
        specialTopics: Array.isArray(rawUser?.specialTopics)
            ? rawUser.specialTopics.filter((s: any) => typeof s === 'string')
            : [],
        name: typeof rawUser?.name === 'string' ? rawUser.name : '',
        email: typeof rawUser?.email === 'string' ? rawUser.email : '',
        image: typeof rawUser?.image === 'string' ? rawUser.image : '',
        role: typeof rawUser?.role === 'string' ? rawUser.role : '' as any,
    }), [rawUser]);
    const [loading, setLoading] = useState(false);

    // Fetch profile from API each time the screen is focused
    useFocusEffect(
        React.useCallback(() => {
            fetchProfile();
        }, [])
    );

    const fetchProfile = async () => {
        setLoading(true);
        try {
            const res = await apiInstance.get('auth/profile');
            const data = res?.data;
            if (data) {
                const { user: userInfo, preferences, wallet } = data;
                // Sanitise the API response before merging into Redux.
                // Raw userInfo may contain fields with unexpected types (arrays,
                // objects, booleans) that crash React Native if rendered directly.
                const safeUserInfo: Partial<import('../../store/slices/userSlice').User> = {
                    id: typeof userInfo?.id === 'string' ? userInfo.id : undefined,
                    name: typeof (userInfo?.displayName || userInfo?.firstName) === 'string'
                        ? (userInfo?.displayName || userInfo?.firstName || '') : '',
                    displayName: typeof userInfo?.displayName === 'string' ? userInfo.displayName : undefined,
                    email: typeof userInfo?.email === 'string' ? userInfo.email : undefined,
                    image: typeof (userInfo?.profilePictureUrl || userInfo?.image) === 'string'
                        ? (userInfo?.profilePictureUrl || userInfo?.image || '') : undefined,
                    role: (userInfo?.userType === 'venter' || userInfo?.userType === 'listener' || userInfo?.userType === 'admin')
                        ? userInfo.userType : (userInfo?.role || ''),
                    userType: typeof userInfo?.userType === 'string' ? userInfo.userType : undefined,
                    phone: typeof userInfo?.phone === 'string' ? userInfo.phone : (userInfo?.phone == null ? null : undefined),
                    isVerified: typeof userInfo?.isVerified === 'boolean' ? userInfo.isVerified : undefined,
                    verificationDocumentStatus: typeof userInfo?.verificationDocumentStatus === 'string'
                        ? userInfo.verificationDocumentStatus : undefined,
                    verificationStatus: typeof userInfo?.verificationStatus === 'string'
                        ? userInfo.verificationStatus : undefined,
                    activeRole: typeof userInfo?.activeRole === 'string' ? userInfo.activeRole : undefined,
                    availableRoles: Array.isArray(userInfo?.availableRoles)
                        ? userInfo.availableRoles.filter((r: any) => typeof r === 'string') : undefined,
                };
                dispatch(updateUser({
                    name: safeUserInfo.name || userInfo?.displayName || userInfo?.firstName || '',
                    email: safeUserInfo.email || '',
                    image: safeUserInfo.image || '',
                    role: safeUserInfo.role || '',
                    balance: wallet?.balanceCurrency ?? wallet?.balanceMinutes ?? 0,
                    gender: typeof preferences?.genderIdentity === 'string' ? preferences.genderIdentity : '',
                    ageGroup: typeof preferences?.ageGroup === 'string' ? preferences.ageGroup : '',
                    culturalBackground: typeof preferences?.culturalBackground === 'string' ? preferences.culturalBackground : '',
                    ethnicity: typeof preferences?.ethnicity === 'string' ? preferences.ethnicity : '',
                    lgbtqIdentity: typeof preferences?.lgbtqIdentity === 'string' ? preferences.lgbtqIdentity : '',
                    faithOrBelief: typeof preferences?.faithOrBelief === 'string' ? preferences.faithOrBelief : '',
                    specialTopics: Array.isArray(preferences?.specialTopics)
                        ? preferences.specialTopics.filter((s: any) => typeof s === 'string')
                        : [],
                    // Safe extra fields from safeUserInfo (all type-checked, no undefined on string fields)
                    id: safeUserInfo.id,
                    displayName: safeUserInfo.displayName,
                    userType: safeUserInfo.userType,
                    phone: safeUserInfo.phone,
                    isVerified: safeUserInfo.isVerified,
                    verificationDocumentStatus: safeUserInfo.verificationDocumentStatus,
                    verificationStatus: safeUserInfo.verificationStatus,
                    activeRole: safeUserInfo.activeRole,
                    availableRoles: safeUserInfo.availableRoles,
                }));
            }
        } catch (error) {
            console.log('Error fetching profile:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleBack = () => navigation.goBack();

    const items = [
        {
            title: t('EditProfile.gender') || 'Gender',
            route: routes.genderIdentity,
            params: { edit: true },
            value: user?.gender || '',
        },
        {
            title: t('EditProfile.culturalBackground') || 'Cultural Background',
            route: routes.racialIdentity,
            params: { edit: true },
            value: user?.culturalBackground || '',
        },
        {
            title: t('EditProfile.ethnicity') || 'Ethnicity',
            route: routes.ethnicity,
            params: { edit: true },
            value: user?.ethnicity || '',
        },
        {
            title: t('EditProfile.ageGroup') || 'Age Group',
            route: routes.ageGroup,
            params: { edit: true },
            value: user?.ageGroup || '',
        },
        {
            title: t('EditProfile.lgbtq') || 'LGBTQ+ Identity',
            route: routes.lgbtqIdentity,
            params: { edit: true },
            value: user?.lgbtqIdentity || '',
        },
        {
            title: t('EditProfile.faith') || 'Faith or Belief',
            route: routes.faithOrBelief,
            params: { edit: true },
            value: user?.faithOrBelief || '',
        },
        // {
        //     title: t('EditProfile.specialTopics'),
        //     route: routes.specialTopics,
        //     params: { edit: true },
        //     value: user?.specialTopics?.join(', ') || '',
        // },
    ];

    const styles = StyleSheet.create({
        content: {
            flex: 1,
        },
        item: {
            paddingVertical: hp(1),
            marginBottom: hp(1),
        },
        value: {
            fontFamily: fontFamilies.medium,
            fontSize: hp(1.6),
            color: theme.white + "cc",
            marginRight: wp(2),
        },
        chevron: {
            width: hp(2),
            height: hp(2),
            tintColor: theme.white + "cc",
        },
        valueContainer: {
            flexDirection: 'row', alignItems: 'center', justifyContent: "space-between",
            // marginBottom: hp(2),
        }
    });

    return (
        <HomeWrapper key={langKey}>
            <Loader isVisible={loading} />
            <ScreenHeader
                title={t('EditProfile.title') || 'Edit Profile'}
                onBackPress={handleBack}
            />
            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                {/* <View style={{ paddingHorizontal: wp(5), paddingBottom: hp(2), marginTop: hp(1) }}>
                    <Text style={{ fontFamily: fontFamilies.medium, fontSize: hp(2.2), color: theme.white, marginBottom: hp(0.5) }}>
                        {t('EditProfile.optionalQuestionsTitle')}
                    </Text>
                    <Text style={{ fontFamily: fontFamilies.medium, fontSize: hp(1.6), color: theme.white + 'cc', marginBottom: hp(2) }}>
                        {t('EditProfile.optionalQuestionsSubtitle')}
                    </Text>
                    <Text style={{ fontFamily: fontFamilies.normal, fontSize: hp(1.6), color: theme.white + '99', marginBottom: hp(2) }}>
                        {t('EditProfile.optionalQuestionsBody1')}
                    </Text>
                    <Text style={{ fontFamily: fontFamilies.normal, fontSize: hp(1.6), color: theme.white + '99', marginBottom: hp(2) }}>
                        {t('EditProfile.optionalQuestionsBody2')}
                    </Text>
                    <Text style={{ fontFamily: fontFamilies.normal, fontSize: hp(1.4), color: theme.white + '66' }}>
                        {t('EditProfile.optionalQuestionsFooter')}
                    </Text>
                </View> */}

                <SettingsContainer style={{ width: '90%', alignSelf: 'center' }}>
                    {items.map((item, index) => (
                        <View style={styles.item}>

                            <SettingsItem
                                style={{ paddingVertical: hp(1) }}
                                type='info'
                                key={index}
                                title={item.title}
                                value={item.value}
                                onPress={() => (navigation.navigate as any)(item.route, item.params)}
                            />
                            <Pressable
                                onPress={() => (navigation.navigate as any)(item.route, item.params)}
                                style={styles.valueContainer}>
                                <Text style={styles.value}>{typeof item?.value === 'string' ? item.value : ''}</Text>

                                <Image source={chevronIcon} style={[styles.chevron, { transform: [{ rotate: '-90deg' }] }]} resizeMode="contain" />

                            </Pressable>
                        </View>

                    ))}
                    <View style={styles.item}>

                        <SettingsItem
                            type='info'
                            title={t('EditProfile.specialTopics') || 'Special Topics'}
                            value={user?.specialTopics?.length ? `${user.specialTopics.length} selected` : ''}
                            onPress={() => (navigation.navigate as any)(routes.specialTopics, { edit: true })}
                        />
                        <Pressable
                            onPress={() => (navigation.navigate as any)(routes.specialTopics, { edit: true })}
                            style={styles.valueContainer}
                        >                        <Text style={styles.value}>{user?.specialTopics?.length ? `${user.specialTopics.length} selected` : ''}</Text>

                            <Image source={chevronIcon} style={[styles.chevron, { transform: [{ rotate: '-90deg' }] }]} resizeMode="contain" />

                        </Pressable>
                    </View>
                </SettingsContainer>
            </ScrollView>
        </HomeWrapper>
    );
};

export default EditProfileScreen;
