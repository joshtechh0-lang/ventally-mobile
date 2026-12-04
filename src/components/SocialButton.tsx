import React from 'react';
import { StyleSheet, TouchableOpacity, Image } from 'react-native';
import { alpha, hp } from '../utils/size';
import { useTheme } from '../theme';
import { getGlassColors } from '../utils/glassColors';
const appleIcon = require('../assets/icons/appleLogin.png');
const googleIcon = require('../assets/icons/google.png');

interface SocialButtonProps {
  icon: string;
  onPress: () => void;
}

const SocialButton: React.FC<SocialButtonProps> = ({ icon, onPress }) => {
  const { theme } = useTheme();

  const styles = StyleSheet.create({
    container: {
      width: hp(7.2),
      height: hp(4.2),
      borderRadius: hp(444),
      justifyContent: 'center',
      alignItems: 'center',
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: `${theme.white}${alpha(20)}`,
    },
    icon: {
      width: hp(2.6),
      height: hp(2.6),
      zIndex: 1,
      resizeMode: 'contain',
    },
  });

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Image
        style={styles.icon}
        source={
          icon === 'apple'
            ? require('../assets/icons/appleLogin.png')
            : require('../assets/icons/google.png')
        }
      />
    </TouchableOpacity>
  );
};

export default SocialButton;
