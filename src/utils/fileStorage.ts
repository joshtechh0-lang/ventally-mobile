// Use dynamic require to avoid RNFS native module loading at module initialization
const getRNFS = () => require("react-native-fs").default;

export const copyImageToPermanentStorage = async (
    sourceUri: string,
    filename?: string
): Promise<string> => {
    try {
        const RNFS = getRNFS();
        const customBgDir = `${RNFS.DocumentDirectoryPath}/custom_backgrounds`;
        const dirExists = await RNFS.exists(customBgDir);
        const finalFilename = filename || `bg_${Date.now()}.jpg`;
        const destPath = `${customBgDir}/${finalFilename}`;
        await RNFS.copyFile(sourceUri, destPath);
        console.log("[copyImageToPermanentStorage] Copied to:", destPath);
        return `file://${destPath}`;
    } catch (error) {
        console.error("[copyImageToPermanentStorage] Error:", error);
        throw error;
    }
};

export const isFileUriValid = async (uri: string): Promise<boolean> => {
    try {
        const RNFS = getRNFS();
        const path = uri.replace("file://", "");
        const exists = await RNFS.exists(path);
        return exists;
    } catch (error) {
        return false;
    }
};

export const deleteCustomBackgroundFile = async (uri: string): Promise<void> => {
    try {
        const RNFS = getRNFS();
        const path = uri.replace("file://", "");
        const exists = await RNFS.exists(path);
        if (exists) { await RNFS.unlink(path); }
    } catch (error) {
        console.error("[deleteCustomBackgroundFile] Error:", error);
    }
};
